import type { CharacteristicSetCallback, CharacteristicValue, PlatformAccessory } from 'homebridge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OperationMode, PauseOption, type Readings, SystemWorkingMode, VentilationMode } from '../src/cts700Data';
import type { CTS700Modbus } from '../src/cts700Modbus';

vi.mock('homebridge', () => ({
  CharacteristicEventTypes: { SET: 'set' },
}));

import { CompactPPlatformAccessory } from '../src/compactPAccessory';
import type { NilanHomebridgePlatform } from '../src/platform';

type SetHandler = (value: CharacteristicValue, callback: CharacteristicSetCallback) => void;

class FakeCharacteristic {
  public setHandler?: SetHandler;
  public props?: Record<string, number>;

  setProps(props: Record<string, number>): this {
    this.props = props;
    return this;
  }

  on(_event: string, handler: SetHandler): this {
    this.setHandler = handler;
    return this;
  }
}

class FakeService {
  public readonly characteristics = new Map<unknown, FakeCharacteristic>();
  public readonly updates: Array<[unknown, unknown]> = [];

  getCharacteristic(characteristic: unknown): FakeCharacteristic {
    const existing = this.characteristics.get(characteristic);
    if (existing) {
      return existing;
    }
    const created = new FakeCharacteristic();
    this.characteristics.set(characteristic, created);
    return created;
  }

  setCharacteristic(characteristic: unknown, value: unknown): this {
    this.updates.push([characteristic, value]);
    return this;
  }

  updateCharacteristic(characteristic: unknown, value: unknown): this {
    this.updates.push([characteristic, value]);
    return this;
  }
}

function createHarness(schedule = false, readingOverrides: Partial<Readings> = {}, contextOverrides: Record<string, unknown> = {}) {
  const Characteristic = {
    Active: Object.assign(Symbol('Active'), { ACTIVE: 1, INACTIVE: 0 }),
    CurrentHeatingCoolingState: Object.assign(Symbol('CurrentHeatingCoolingState'), { COOL: 2, HEAT: 1, OFF: 0 }),
    CurrentRelativeHumidity: Symbol('CurrentRelativeHumidity'),
    CurrentTemperature: Symbol('CurrentTemperature'),
    FirmwareRevision: Symbol('FirmwareRevision'),
    FilterChangeIndication: Object.assign(Symbol('FilterChangeIndication'), { CHANGE_FILTER: 1, FILTER_OK: 0 }),
    FilterLifeLevel: Symbol('FilterLifeLevel'),
    Manufacturer: Symbol('Manufacturer'),
    Model: Symbol('Model'),
    RotationSpeed: Symbol('RotationSpeed'),
    ResetFilterIndication: Symbol('ResetFilterIndication'),
    SerialNumber: Symbol('SerialNumber'),
    TargetHeatingCoolingState: Object.assign(Symbol('TargetHeatingCoolingState'), { AUTO: 3, COOL: 2, HEAT: 1, OFF: 0 }),
    TargetTemperature: Symbol('TargetTemperature'),
    TemperatureDisplayUnits: Object.assign(Symbol('TemperatureDisplayUnits'), { CELSIUS: 0 }),
  };
  const ServiceTypes = {
    AccessoryInformation: Symbol('AccessoryInformation'),
    Fanv2: Symbol('Fanv2'),
    FilterMaintenance: Symbol('FilterMaintenance'),
    TemperatureSensor: Symbol('TemperatureSensor'),
    Thermostat: Symbol('Thermostat'),
  };
  const informationService = new FakeService();
  const services = new Map<string, FakeService>();
  const accessory = {
    addService: vi.fn((_type: unknown, _name: string, subtype: string) => {
      const service = new FakeService();
      services.set(subtype, service);
      return service;
    }),
    context: { device: { host: '192.0.2.1', schedule }, ...contextOverrides },
    getService: vi.fn(() => informationService),
    getServiceById: vi.fn((_type: unknown, subtype: string) => services.get(subtype)),
  };
  const platform = {
    api: {
      updatePlatformAccessories: vi.fn(),
    },
    Characteristic,
    Service: ServiceTypes,
    log: {
      debug: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
    },
  };
  const modbus = {
    close: vi.fn(),
    fetchActiveWeekProgramForDateTime: vi.fn(),
    fetchMetadata: vi.fn().mockResolvedValue({ macAddress: '00:11:22:33:44:55', softwareVersion: '1.2.3' }),
    fetchReadings: vi.fn().mockResolvedValue({
      actualHumidity: 48,
      inletFanControl: 60,
      inletFilterReplacementInterval: 90,
      inletFilterElapsedDays: 59,
      outletFilterReplacementInterval: 90,
      outletFilterElapsedDays: 90,
      currentDateTime: { second: 1, minute: 2, hour: 3, day: 4, weekDay: 5, month: 6, year: 26 },
      dhwTankTopTemperature: 51,
      outdoorTemperature: -5,
      panelTemperature: 20,
      roomTemperature: 21,
      ...readingOverrides,
    }),
    fetchSettings: vi.fn().mockResolvedValue({
      dhwTemperatureSetPoint: 50,
      fanSpeed: 60,
      operationMode: OperationMode.Heating,
      paused: PauseOption.Disabled,
      roomTemperatureSetPoint: 22,
      systemWorkingMode: SystemWorkingMode.Manual,
      ventilationMode: VentilationMode.Auto,
    }),
    writeDHWPaused: vi.fn().mockResolvedValue(PauseOption.Disabled),
    writeDHWSetPoint: vi.fn().mockResolvedValue(50),
    writeFanSpeed: vi.fn().mockResolvedValue(60),
    resetInletFilter: vi.fn().mockResolvedValue(1),
    resetOutletFilter: vi.fn().mockResolvedValue(1),
    writeRoomTemperatureSetPoint: vi.fn().mockResolvedValue(22),
    writeVentilationMode: vi.fn().mockResolvedValue(VentilationMode.Auto),
    writeVentilationPaused: vi.fn().mockResolvedValue(PauseOption.Disabled),
  };
  let didConnect: (() => void) | undefined;
  let connectionFailed: ((error: unknown) => void) | undefined;
  const handler = new CompactPPlatformAccessory(
    platform as unknown as NilanHomebridgePlatform,
    accessory as unknown as PlatformAccessory,
    (_host, callback, failed) => {
      didConnect = callback;
      connectionFailed = failed;
      return modbus as unknown as CTS700Modbus;
    },
  );

  return {
    accessory,
    Characteristic,
    connectionFailed: (error: unknown) => connectionFailed?.(error),
    didConnect: () => didConnect?.(),
    handler,
    informationService,
    modbus,
    platform,
    services,
  };
}

async function invokeSet(service: FakeService, characteristic: unknown, value: CharacteristicValue) {
  const callback = vi.fn();
  service.getCharacteristic(characteristic).setHandler!(value, callback);
  await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(null));
}

async function invokeSetFailure(service: FakeService, characteristic: unknown, value: CharacteristicValue) {
  const callback = vi.fn();
  service.getCharacteristic(characteristic).setHandler!(value, callback);
  await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(expect.any(Error)));
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CompactPPlatformAccessory', () => {
  it('loads metadata after Modbus connects', async () => {
    const { Characteristic, didConnect, informationService } = createHarness();

    didConnect();
    await vi.waitFor(() => expect(informationService.updates).toContainEqual([Characteristic.SerialNumber, '00:11:22:33:44:55']));
    expect(informationService.updates).toContainEqual([Characteristic.FirmwareRevision, '1.2.3']);
  });

  it('routes HomeKit writes through component-preserving pause operations', async () => {
    const { Characteristic, modbus, services } = createHarness();

    await invokeSet(services.get('compact-p-fan')!, Characteristic.Active, Characteristic.Active.INACTIVE);
    await invokeSet(services.get('compact-p-dhw')!, Characteristic.TargetHeatingCoolingState,
      Characteristic.TargetHeatingCoolingState.OFF);
    await invokeSet(services.get('compact-p-temperature')!, Characteristic.TargetHeatingCoolingState,
      Characteristic.TargetHeatingCoolingState.HEAT);

    expect(modbus.writeVentilationPaused).toHaveBeenNthCalledWith(1, true);
    expect(modbus.writeDHWPaused).toHaveBeenCalledWith(true);
    expect(modbus.writeVentilationPaused).toHaveBeenLastCalledWith(false);
    expect(modbus.writeVentilationMode).toHaveBeenCalledWith(VentilationMode.Heating);
  });

  it('uses the controller-supported DHW temperature and mode ranges', () => {
    const { Characteristic, services } = createHarness();

    expect(services.get('compact-p-dhw')!.getCharacteristic(Characteristic.TargetTemperature).props).toMatchObject({
      minValue: 10,
      maxValue: 65,
    });
    expect(services.get('compact-p-dhw')!.getCharacteristic(Characteristic.CurrentHeatingCoolingState).props).toMatchObject({
      minValue: Characteristic.CurrentHeatingCoolingState.OFF,
      maxValue: Characteristic.CurrentHeatingCoolingState.HEAT,
      minStep: 1,
      validValues: [Characteristic.CurrentHeatingCoolingState.OFF, Characteristic.CurrentHeatingCoolingState.HEAT],
    });
    expect(services.get('compact-p-dhw')!.getCharacteristic(Characteristic.TargetHeatingCoolingState).props).toMatchObject({
      minValue: Characteristic.TargetHeatingCoolingState.OFF,
      maxValue: Characteristic.TargetHeatingCoolingState.HEAT,
      minStep: 1,
      validValues: [Characteristic.TargetHeatingCoolingState.OFF, Characteristic.TargetHeatingCoolingState.HEAT],
    });
  });

  it('rejects unsupported DHW cooling and automatic modes', async () => {
    const { Characteristic, modbus, services } = createHarness();
    const dhw = services.get('compact-p-dhw')!;

    await invokeSetFailure(dhw, Characteristic.TargetHeatingCoolingState, Characteristic.TargetHeatingCoolingState.COOL);
    await invokeSetFailure(dhw, Characteristic.TargetHeatingCoolingState, Characteristic.TargetHeatingCoolingState.AUTO);

    expect(modbus.writeDHWPaused).not.toHaveBeenCalled();
  });

  it('supports the full effective fan-output range', () => {
    const { Characteristic, services } = createHarness();

    expect(services.get('compact-p-fan')!.getCharacteristic(Characteristic.RotationSpeed).props).toMatchObject({
      minValue: 0,
      maxValue: 100,
      minStep: 1,
    });
  });

  it('polls readings and settings into HomeKit services', async () => {
    const { Characteristic, modbus, services } = createHarness();

    await vi.advanceTimersByTimeAsync(10000);

    expect(modbus.fetchReadings).toHaveBeenCalledOnce();
    expect(modbus.fetchSettings).toHaveBeenCalledOnce();
    expect(services.get('compact-p-temperature')!.updates).toContainEqual([Characteristic.CurrentTemperature, 21]);
    expect(services.get('compact-p-fan')!.updates).toContainEqual([Characteristic.RotationSpeed, 60]);
    expect(services.get('compact-p-dhw')!.updates).toContainEqual([Characteristic.TargetTemperature, 50]);
    expect(services.get('compact-p-inlet-filter')!.updates).toContainEqual([Characteristic.FilterLifeLevel, 34]);
    expect(services.get('compact-p-inlet-filter')!.updates).toContainEqual([
      Characteristic.FilterChangeIndication,
      Characteristic.FilterChangeIndication.FILTER_OK,
    ]);
    expect(services.get('compact-p-outlet-filter')!.updates).toContainEqual([Characteristic.FilterLifeLevel, 0]);
    expect(services.get('compact-p-outlet-filter')!.updates).toContainEqual([
      Characteristic.FilterChangeIndication,
      Characteristic.FilterChangeIndication.CHANGE_FILTER,
    ]);
  });

  it('reads automatic targets from the week schedule without writing them to user registers', async () => {
    const { Characteristic, modbus, services } = createHarness(true, { inletFanControl: 40 });
    modbus.fetchSettings.mockResolvedValue({
      dhwTemperatureSetPoint: 50,
      fanSpeed: 60,
      operationMode: OperationMode.Heating,
      paused: PauseOption.Disabled,
      roomTemperatureSetPoint: 22,
      systemWorkingMode: SystemWorkingMode.Auto,
      ventilationMode: VentilationMode.Auto,
    });
    modbus.fetchActiveWeekProgramForDateTime.mockResolvedValue({
      dhwTemperature: 48,
      fanSpeed: 40,
      flags: 0,
      hour: 3,
      minute: 0,
      temperature: 20,
      weekDay: 5,
    });

    await vi.advanceTimersByTimeAsync(10000);

    expect(modbus.fetchActiveWeekProgramForDateTime).toHaveBeenCalledOnce();
    expect(services.get('compact-p-fan')!.updates).toContainEqual([Characteristic.RotationSpeed, 40]);
    expect(services.get('compact-p-temperature')!.updates).toContainEqual([Characteristic.TargetTemperature, 20]);
    expect(services.get('compact-p-dhw')!.updates).toContainEqual([Characteristic.TargetTemperature, 48]);
    expect(modbus.writeFanSpeed).not.toHaveBeenCalled();
    expect(modbus.writeRoomTemperatureSetPoint).not.toHaveBeenCalled();
    expect(modbus.writeDHWSetPoint).not.toHaveBeenCalled();
  });

  it('uses user targets and skips the schedule outside automatic working mode', async () => {
    const { Characteristic, modbus, services } = createHarness(true);

    await vi.advanceTimersByTimeAsync(10000);

    expect(modbus.fetchActiveWeekProgramForDateTime).not.toHaveBeenCalled();
    expect(services.get('compact-p-fan')!.updates).toContainEqual([Characteristic.RotationSpeed, 60]);
    expect(services.get('compact-p-temperature')!.updates).toContainEqual([Characteristic.TargetTemperature, 22]);
    expect(services.get('compact-p-dhw')!.updates).toContainEqual([Characteristic.TargetTemperature, 50]);
  });

  it('maps forced cooling writes and controller state to HomeKit', async () => {
    const { Characteristic, modbus, services } = createHarness();
    modbus.fetchSettings.mockResolvedValue({
      ...await modbus.fetchSettings(),
      operationMode: OperationMode.Cooling,
      ventilationMode: VentilationMode.Cooling,
    });
    modbus.fetchSettings.mockClear();

    await invokeSet(
      services.get('compact-p-temperature')!,
      Characteristic.TargetHeatingCoolingState,
      Characteristic.TargetHeatingCoolingState.COOL,
    );
    await vi.advanceTimersByTimeAsync(10000);

    expect(modbus.writeVentilationMode).toHaveBeenCalledWith(VentilationMode.Cooling);
    expect(services.get('compact-p-temperature')!.updates).toContainEqual([
      Characteristic.TargetHeatingCoolingState,
      Characteristic.TargetHeatingCoolingState.COOL,
    ]);
    expect(services.get('compact-p-temperature')!.updates).toContainEqual([
      Characteristic.CurrentHeatingCoolingState,
      Characteristic.CurrentHeatingCoolingState.COOL,
    ]);
  });

  it('does not record a temperature override when the controller write fails', async () => {
    const { Characteristic, modbus, services } = createHarness(true);
    modbus.fetchSettings.mockResolvedValue({
      ...await modbus.fetchSettings(),
      systemWorkingMode: SystemWorkingMode.Auto,
    });
    modbus.fetchSettings.mockClear();
    modbus.fetchActiveWeekProgramForDateTime.mockResolvedValue({
      dhwTemperature: 48,
      fanSpeed: 40,
      flags: 0,
      hour: 3,
      minute: 0,
      temperature: 20,
      weekDay: 5,
    });
    modbus.writeRoomTemperatureSetPoint.mockRejectedValueOnce(new Error('write failed'));

    await vi.advanceTimersByTimeAsync(10000);
    await invokeSetFailure(services.get('compact-p-temperature')!, Characteristic.TargetTemperature, 23);
    await vi.advanceTimersByTimeAsync(10000);

    expect(services.get('compact-p-temperature')!.updates.at(-1)).toEqual([Characteristic.TargetTemperature, 20]);
  });

  it('reports effective fan output after a write without retrying the user target', async () => {
    const { Characteristic, modbus, services } = createHarness(true, { inletFanControl: 40 });
    modbus.fetchSettings.mockResolvedValue({
      dhwTemperatureSetPoint: 50,
      fanSpeed: 60,
      operationMode: OperationMode.Heating,
      paused: PauseOption.Disabled,
      roomTemperatureSetPoint: 22,
      systemWorkingMode: SystemWorkingMode.Auto,
      ventilationMode: VentilationMode.Auto,
    });
    modbus.fetchActiveWeekProgramForDateTime.mockResolvedValue({
      dhwTemperature: 48,
      fanSpeed: 40,
      flags: 0,
      hour: 3,
      minute: 0,
      temperature: 20,
      weekDay: 5,
    });

    await vi.advanceTimersByTimeAsync(10000);
    await invokeSet(services.get('compact-p-fan')!, Characteristic.RotationSpeed, 60);
    modbus.fetchReadings.mockResolvedValue({
      ...await modbus.fetchReadings(),
      inletFanControl: 63,
    });
    modbus.fetchReadings.mockClear();
    await vi.advanceTimersByTimeAsync(10000);

    expect(modbus.writeFanSpeed).toHaveBeenCalledOnce();
    expect(modbus.writeFanSpeed).toHaveBeenCalledWith(60);
    expect(services.get('compact-p-fan')!.updates.at(-1)).toEqual([Characteristic.RotationSpeed, 63]);
  });

  it('reports a ventilation pause as inactive with zero effective speed', async () => {
    const { Characteristic, modbus, services } = createHarness(false, { inletFanControl: 60 });
    modbus.fetchSettings.mockResolvedValue({
      ...await modbus.fetchSettings(),
      paused: PauseOption.Ventilation,
    });
    modbus.fetchSettings.mockClear();

    await vi.advanceTimersByTimeAsync(10000);

    expect(services.get('compact-p-fan')!.updates).toContainEqual([Characteristic.Active, Characteristic.Active.INACTIVE]);
    expect(services.get('compact-p-fan')!.updates).toContainEqual([Characteristic.RotationSpeed, 0]);
  });

  it('maps a zero speed request to ventilation pause and clamps a running request to the controller minimum', async () => {
    const { Characteristic, modbus, services } = createHarness();

    await invokeSet(services.get('compact-p-fan')!, Characteristic.RotationSpeed, 0);
    await invokeSet(services.get('compact-p-fan')!, Characteristic.RotationSpeed, 10);

    expect(modbus.writeVentilationPaused).toHaveBeenCalledWith(true);
    expect(modbus.writeFanSpeed).toHaveBeenCalledWith(20);
  });

  it('handles the separate active and speed writes sent when HomeKit starts the fan', async () => {
    const { Characteristic, modbus, services } = createHarness();

    await invokeSet(services.get('compact-p-fan')!, Characteristic.Active, Characteristic.Active.ACTIVE);
    await invokeSet(services.get('compact-p-fan')!, Characteristic.RotationSpeed, 50);

    expect(modbus.writeVentilationPaused).toHaveBeenCalledWith(false);
    expect(modbus.writeFanSpeed).toHaveBeenCalledWith(50);
  });

  it('persists and restores a recent room-temperature override', async () => {
    const first = createHarness(true);
    first.modbus.fetchSettings.mockResolvedValue({
      ...await first.modbus.fetchSettings(),
      systemWorkingMode: SystemWorkingMode.Auto,
    });
    first.modbus.fetchSettings.mockClear();
    first.modbus.fetchActiveWeekProgramForDateTime.mockResolvedValue({
      dhwTemperature: 48,
      fanSpeed: 40,
      flags: 0,
      hour: 3,
      minute: 0,
      temperature: 20,
      weekDay: 5,
    });

    await vi.advanceTimersByTimeAsync(10000);
    await invokeSet(first.services.get('compact-p-temperature')!, first.Characteristic.TargetTemperature, 23);
    first.modbus.fetchSettings.mockResolvedValue({
      ...await first.modbus.fetchSettings(),
      roomTemperatureSetPoint: 23,
    });
    first.modbus.fetchSettings.mockClear();
    await vi.advanceTimersByTimeAsync(10000);

    const snapshot = first.accessory.context.targetResolverState;
    expect(snapshot).toBeDefined();
    expect(first.platform.api.updatePlatformAccessories).toHaveBeenCalled();
    first.handler.shutdown();

    const restored = createHarness(
      true,
      { currentDateTime: { second: 1, minute: 3, hour: 3, day: 4, weekDay: 5, month: 6, year: 26 } },
      { targetResolverState: snapshot },
    );
    restored.modbus.fetchSettings.mockResolvedValue({
      ...await restored.modbus.fetchSettings(),
      roomTemperatureSetPoint: 23,
      systemWorkingMode: SystemWorkingMode.Auto,
    });
    restored.modbus.fetchSettings.mockClear();
    restored.modbus.fetchActiveWeekProgramForDateTime.mockResolvedValue({
      dhwTemperature: 48,
      fanSpeed: 40,
      flags: 0,
      hour: 3,
      minute: 0,
      temperature: 20,
      weekDay: 5,
    });

    await vi.advanceTimersByTimeAsync(10000);

    expect(restored.services.get('compact-p-temperature')!.updates.at(-1)).toEqual([
      restored.Characteristic.TargetTemperature,
      23,
    ]);
  });

  it('resets inlet and outlet filter counters from HomeKit', async () => {
    const { Characteristic, modbus, services } = createHarness();

    await invokeSet(services.get('compact-p-inlet-filter')!, Characteristic.ResetFilterIndication, 0);
    await invokeSet(services.get('compact-p-inlet-filter')!, Characteristic.ResetFilterIndication, 1);
    await invokeSet(services.get('compact-p-outlet-filter')!, Characteristic.ResetFilterIndication, 1);

    expect(modbus.resetInletFilter).toHaveBeenCalledOnce();
    expect(modbus.resetOutletFilter).toHaveBeenCalledOnce();
  });

  it('clamps time-based filter life at reset and when overdue', async () => {
    const { Characteristic, services } = createHarness(false, {
      inletFilterElapsedDays: 0,
      outletFilterElapsedDays: 100,
    });

    await vi.advanceTimersByTimeAsync(10000);

    expect(services.get('compact-p-inlet-filter')!.updates).toContainEqual([Characteristic.FilterLifeLevel, 100]);
    expect(services.get('compact-p-inlet-filter')!.updates).toContainEqual([
      Characteristic.FilterChangeIndication,
      Characteristic.FilterChangeIndication.FILTER_OK,
    ]);
    expect(services.get('compact-p-outlet-filter')!.updates).toContainEqual([Characteristic.FilterLifeLevel, 0]);
    expect(services.get('compact-p-outlet-filter')!.updates).toContainEqual([
      Characteristic.FilterChangeIndication,
      Characteristic.FilterChangeIndication.CHANGE_FILTER,
    ]);
  });

  it('continues updating other characteristics when filter counters are unavailable', async () => {
    const { Characteristic, platform, services } = createHarness(false, {
      inletFilterReplacementInterval: null,
      outletFilterElapsedDays: null,
      roomTemperature: 23,
    });

    await vi.advanceTimersByTimeAsync(20000);

    expect(services.get('compact-p-temperature')!.updates).toContainEqual([Characteristic.CurrentTemperature, 23]);
    expect(services.get('compact-p-inlet-filter')!.updates)
      .not.toContainEqual(expect.arrayContaining([Characteristic.FilterLifeLevel]));
    expect(platform.log.warn).toHaveBeenCalledOnce();
  });

  it('does not overlap slow polling cycles', async () => {
    const { modbus } = createHarness();
    let resolveReadings: ((value: unknown) => void) | undefined;
    modbus.fetchReadings.mockImplementationOnce(() => new Promise(resolve => {
      resolveReadings = resolve;
    }));

    await vi.advanceTimersByTimeAsync(10000);
    await vi.advanceTimersByTimeAsync(10000);
    expect(modbus.fetchReadings).toHaveBeenCalledOnce();

    resolveReadings!({
      actualHumidity: 48,
      inletFanControl: 60,
      inletFilterReplacementInterval: 90,
      inletFilterElapsedDays: 59,
      outletFilterReplacementInterval: 90,
      outletFilterElapsedDays: 100,
      currentDateTime: { second: 1, minute: 2, hour: 3, day: 4, weekDay: 5, month: 6, year: 26 },
      dhwTankTopTemperature: 51,
      outdoorTemperature: -5,
      panelTemperature: 20,
      roomTemperature: 21,
    });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(10000);
    expect(modbus.fetchReadings).toHaveBeenCalledTimes(2);
  });

  it('recovers on the next cycle after a polling failure', async () => {
    const { Characteristic, modbus, platform, services } = createHarness();
    modbus.fetchReadings.mockRejectedValueOnce(new Error('temporary read failure'));

    await vi.advanceTimersByTimeAsync(10000);
    expect(platform.log.error).toHaveBeenCalledWith('Could not update readings and settings.', 'temporary read failure');

    await vi.advanceTimersByTimeAsync(10000);

    expect(modbus.fetchReadings).toHaveBeenCalledTimes(2);
    expect(services.get('compact-p-temperature')!.updates).toContainEqual([Characteristic.CurrentTemperature, 21]);
  });

  it('reports the user fan target and warns once while fan output is unavailable', async () => {
    const { Characteristic, modbus, platform, services } = createHarness(false, { inletFanControl: null });
    modbus.fetchSettings.mockResolvedValue({ ...await modbus.fetchSettings(), fanSpeed: 45 });

    await vi.advanceTimersByTimeAsync(20000);

    expect(services.get('compact-p-fan')!.updates).toContainEqual([Characteristic.RotationSpeed, 45]);
    expect(platform.log.warn).toHaveBeenCalledOnce();
    expect(platform.log.warn).toHaveBeenCalledWith('Inlet fan output is unavailable; reporting the user fan-speed target instead.');

    modbus.fetchReadings.mockResolvedValue({ ...await modbus.fetchReadings(), inletFanControl: 52 });
    await vi.advanceTimersByTimeAsync(10000);

    expect(services.get('compact-p-fan')!.updates.at(-1)).toEqual([Characteristic.RotationSpeed, 52]);
    expect(platform.log.info).toHaveBeenCalledWith('Inlet fan output is available again.');
  });

  it('uses user targets and warns once when the working mode is unavailable with a schedule enabled', async () => {
    const { Characteristic, modbus, platform, services } = createHarness(true);
    modbus.fetchSettings.mockResolvedValue({ ...await modbus.fetchSettings(), systemWorkingMode: null });

    await vi.advanceTimersByTimeAsync(20000);

    expect(modbus.fetchActiveWeekProgramForDateTime).not.toHaveBeenCalled();
    expect(services.get('compact-p-temperature')!.updates).toContainEqual([Characteristic.TargetTemperature, 22]);
    expect(platform.log.warn).toHaveBeenCalledOnce();
    expect(platform.log.warn).toHaveBeenCalledWith(expect.stringContaining('System working mode is unavailable'));
  });

  it('keeps an override and its snapshot when one poll cannot read the working mode', async () => {
    const { Characteristic, accessory, modbus, services } = createHarness(true);
    const autoSettings = { ...await modbus.fetchSettings(), systemWorkingMode: SystemWorkingMode.Auto };
    modbus.fetchSettings.mockResolvedValue(autoSettings);
    modbus.fetchSettings.mockClear();
    modbus.fetchActiveWeekProgramForDateTime.mockResolvedValue({
      dhwTemperature: 48,
      fanSpeed: 40,
      flags: 0,
      hour: 3,
      minute: 0,
      temperature: 20,
      weekDay: 5,
    });
    await vi.advanceTimersByTimeAsync(10000);
    await invokeSet(services.get('compact-p-temperature')!, Characteristic.TargetTemperature, 23);
    const userSettings = { ...autoSettings, roomTemperatureSetPoint: 23 };
    modbus.fetchSettings.mockResolvedValue(userSettings);
    await vi.advanceTimersByTimeAsync(10000);
    const snapshot = accessory.context.targetResolverState;
    expect(snapshot).toBeDefined();

    modbus.fetchSettings.mockResolvedValue({ ...userSettings, systemWorkingMode: null });
    await vi.advanceTimersByTimeAsync(10000);

    expect(services.get('compact-p-temperature')!.updates.at(-1)).toEqual([Characteristic.TargetTemperature, 23]);
    expect(accessory.context.targetResolverState).toBeDefined();

    modbus.fetchSettings.mockResolvedValue(userSettings);
    await vi.advanceTimersByTimeAsync(10000);

    expect(services.get('compact-p-temperature')!.updates.at(-1)).toEqual([Characteristic.TargetTemperature, 23]);
    expect(accessory.context.targetResolverState).toBeDefined();
  });

  it('logs a readable polling failure once per outage and reports recovery', async () => {
    const { modbus, platform } = createHarness();
    const timedOut = { name: 'TransactionTimedOutError', message: 'Timed out', errno: 'ETIMEDOUT' };
    modbus.fetchReadings.mockRejectedValueOnce(timedOut).mockRejectedValueOnce(timedOut);

    await vi.advanceTimersByTimeAsync(20000);

    expect(platform.log.error).toHaveBeenCalledOnce();
    expect(platform.log.error).toHaveBeenCalledWith('Could not update readings and settings.', 'Timed out');
    expect(platform.log.debug).toHaveBeenCalledWith('Could not update readings and settings.', 'Timed out');

    await vi.advanceTimersByTimeAsync(10000);

    expect(platform.log.info).toHaveBeenCalledWith('Readings and settings are updating again.');
  });

  it('warns once per connection outage and reports the reconnection', () => {
    const { connectionFailed, didConnect, platform } = createHarness();

    connectionFailed({ name: 'Error', message: 'connect ECONNREFUSED', errno: 'ECONNREFUSED' });
    connectionFailed({ name: 'Error', message: 'connect ECONNREFUSED', errno: 'ECONNREFUSED' });

    expect(platform.log.warn).toHaveBeenCalledOnce();
    expect(platform.log.warn).toHaveBeenCalledWith('Could not connect to the CTS700 controller.', 'connect ECONNREFUSED');
    expect(platform.log.debug).toHaveBeenCalledWith('Could not connect to the CTS700 controller.', 'connect ECONNREFUSED');

    didConnect();

    expect(platform.log.info).toHaveBeenCalledWith('Connected to the CTS700 controller.');
  });

  it('passes a readable error to HomeKit when a write fails with a modbus-serial error object', async () => {
    const { Characteristic, modbus, services } = createHarness();
    modbus.writeFanSpeed.mockRejectedValueOnce({ name: 'PortNotOpenError', message: 'Port Not Open', errno: 'ECONNREFUSED' });
    const callback = vi.fn();

    services.get('compact-p-fan')!.getCharacteristic(Characteristic.RotationSpeed).setHandler!(50, callback);

    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(expect.any(Error)));
    expect(callback.mock.calls[0][0].message).toBe('Port Not Open');
  });

  it('keeps a cached override snapshot when shutting down before a poll evaluated it', async () => {
    const snapshot = { version: 1 };
    const { accessory, handler, modbus, platform } = createHarness(true, {}, { targetResolverState: snapshot });
    modbus.fetchSettings.mockRejectedValueOnce(new Error('temporary read failure'));

    await vi.advanceTimersByTimeAsync(10000);
    handler.shutdown();

    expect(accessory.context.targetResolverState).toBe(snapshot);
    expect(platform.api.updatePlatformAccessories).not.toHaveBeenCalled();
  });

  it('cleans up polling and Modbus state on shutdown', async () => {
    const { handler, modbus } = createHarness();

    handler.shutdown();
    await vi.advanceTimersByTimeAsync(20000);

    expect(modbus.close).toHaveBeenCalledOnce();
    expect(modbus.fetchReadings).not.toHaveBeenCalled();
  });
});
