export enum Register {
	// Current system working mode (read-only).
	// 0 Idle, 1 Auto, 2 Extended operate, 3 Manual, 4 LON, 5 Service.
	SystemWorkingMode = 1047,
	// Pause is ID of register holding the pause flag
	// 0 (Disabled)
	// 1 (Pause ventilation)
	// 2 (Pause DHW)
	// 3 (Pause all)
	Pause = 4727,
	// FanSpeed is ID of register holding desired FanSpeed value
	FanSpeed = 4747,
	// DesiredRoomTemperature is ID of register holding desired room temperature in C times 10.
	// Example: 23.5 C is stored as 235.
	RoomTemperatureSetPoint = 4746,
	// MasterSensorTemperature is ID of register holding the temperature that 
	// is used for regulation.
	MasterSensorTemperature = 5088,
	// Temperature at the CTS700 panel
	PanelTemperature = 4713,
	// OutdoorTemperature is ID of register outdoor temperature
	OutdoorTemperature = 5152,
	// ActualHumidity is ID of register holding actual humidity value
	ActualHumidity = 4716,
	// Current inlet-fan control output (0-100%). This is an observed output, not a target.
	InletFanControl = 4699,
	// Software filter replacement intervals and elapsed times are measured in days.
	InletFilterReplacementInterval = 1326,
	OutletFilterReplacementInterval = 1327,
	InletFilterElapsedDays = 1328,
	OutletFilterElapsedDays = 1329,
	// Writing 1 resets the corresponding software filter elapsed-time counter.
	InletFilterReset = 4756,
	OutletFilterReset = 4757,
	// DHWTopTankTemperature is ID of register holding T11 top DHW tank temperature
	DHWTopTankTemperature = 5162,
	// DHWBottomTankTemperature is ID of register holding T12 bottom DHW tank temperature
	DHWBottomTankTemperature = 5163,
	// DHWSetPoint is ID of register holding desired DHW temperature
	DHWTemperatureSetPoint = 5548,
	// Forced operation mode.
	// 0 (Auto)
	// 1 (Cooling)
	// 2 (Heating)
	VentilationMode = 2402,
	// Current regulation mode
	// 0 Mode isn't defined.
	// 1 Cooling mode.
	// 2 Heating mode.
	// 3 Ventilation mode.
	// 4 Hot water mode.
	OperationMode = 5432,
	// Current Date-Time value.
	CurrentTime = 4722,
	// First 14 program records of Week Program.
	FirstWeekProgram = 573,
	// Kept as an alias for consumers compiled against the original typo.
	FistWeekProgram = FirstWeekProgram,
	// Second 14 program records of Week Program.
	SecondWeekProgram = 643,
	// Third 14 program records of Week Program.
	ThirdWeekProgram = 713,
	// The MAC address for main board device.
	// Reg1 Hi-byte: MAC 1-st byte
	// Reg1 Lo-byte: MAC 2-nd byte
	// Reg2 Hi-byte: MAC 3-rd byte
	// Reg2 Lo-byte: MAC 4-th byte
	// Reg3 Hi-byte: MAC 5-th byte
	// Reg3 Lo-byte: MAC 6-th byte
	// The rest: Reserved
	MacAddress = 1330,
	// Software version.
	// Registers quantity : 2
	// Reg1 Hi-byte: Major version number
	// Reg1 Lo-byte:Hi Middle version number
	// Reg2 Hi-byte: Lo Middle version number
	// Reg2 Lo-byte:Minor version number
	SoftwareVersion = 5065
  }

export enum PauseOption {
    // Disabled represents no pause option being set
	Disabled = 0,
	// Ventilation represents just ventilation being paused
	Ventilation,
	// DHW represents just hot water production being paused
	DHW,
	// All represents all operations being paused
	All,
  }

export enum VentilationMode {
    // Auto represents automatic heading or cooling operation
	Auto = 0,
	// Cooling represents forced cooling mode
	Cooling,
	// Heating represents forced heating mode
	Heating
  }

export enum OperationMode {
	// Mode isn't defined.
	Undefined = 0,
	// Cooling mode.
	Cooling,
	// Heating mode.
	Heating,
	// Ventilation mode.
	Ventilation,
	// Hot water mode.
	DHW
  }

export enum SystemWorkingMode {
	Idle = 0,
	Auto,
	ExtendedOperate,
	Manual,
	LON,
	Service,
  }

// Device metadata for the Nilan system
export interface Metadata {
    // The Serial number of control board.
	macAddress: string;
	// Software version.
	softwareVersion: string;
}


// Settings of Nilan system
export interface Settings {
	// Coarse controller working state. Auto does not distinguish schedule control from a temporary user override.
	// Null when the controller rejects the register or reports an unknown value.
	systemWorkingMode: SystemWorkingMode | null;
    // Paused tells if operation is currently paused
	paused: PauseOption;
	// User fan-speed register after decoding (0-100%; explicit writes are limited to 20-100%).
	fanSpeed: number;
	// Desired room temperature after decoding (5-50°C).
	roomTemperatureSetPoint: number;
	// Desired DHW temperature after decoding (10-65°C).
	dhwTemperatureSetPoint: number;
	// Ventilation mode indicates automatic or forced aur conditioning operation
	ventilationMode: VentilationMode;
	// The current operation mode of the unit.
	operationMode: OperationMode;
}

// Readings from Nilan sensors
export interface Readings {
	// Room temperature after decoding in °C.
	roomTemperature: number;
	// Outdoor temperature after decoding in °C.
	outdoorTemperature: number;
	// Panel temperature after decoding in °C.
	panelTemperature: number;
	// Actual humidity of air (0-100%)
	actualHumidity: number;
	// Current inlet-fan control output (0-100%). Null when the controller rejects the register or reports an
	// out-of-range value.
	inletFanControl: number | null;
	// Software filter replacement intervals and elapsed times in days.
	inletFilterReplacementInterval: number | null;
	inletFilterElapsedDays: number | null;
	outletFilterReplacementInterval: number | null;
	outletFilterElapsedDays: number | null;
	// DHW tank top temperature after decoding in °C.
	dhwTankTopTemperature: number;
	// Current device time.
	currentDateTime: DateTime;
}

// Nilan date / time entry
export interface DateTime {
	// Seconds (0 ÷ 59)
	second: number;
	// Minutes (0 ÷ 59)
	minute: number;
	// Hours (0 ÷ 23)
	hour: number;
	// Day (1 ÷ 31)
	day: number;
	// Day of week (1 ÷ 7)
	weekDay: number;
	// Month (1 ÷ 12)
	month: number;
	// Year (0 ÷ 38)
	year: number;
}

// Nilan date / time entry
export interface WeekScheduleRecord {
	// Day of week (1 ÷ 7)
	weekDay: number;
	// Hours (0 ÷ 23)
	hour: number;
	// Minutes (0 ÷ 59)
	minute: number;
	// Room target after decoding (5°C ÷ 50°C).
	temperature: number;
	// DHW target after decoding (10°C ÷ 60°C).
	dhwTemperature: number;
	// Flag bitmask
	flags: number;
	// 0 ÷ 100 (%)
	fanSpeed: number;
}
