using System;
using System.Collections.Generic;
using System.Text;
using System.Runtime.InteropServices;

namespace Lively.Helpers.Hardware
{
    //ref:
    //https://docs.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-getsystempowerstatus
    //https://docs.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-system_power_status
    public static class PowerUtil
    {
        private static readonly SystemPowerStatus sps = new SystemPowerStatus();

        public static bool GetSystemPowerStatus(ref SystemPowerStatus sps)
        {
            return GetSystemPowerStatus(sps);
        }

        public static SystemStatusFlag GetBatterySaverStatus()
        {
            return GetSystemPowerStatus(sps) ? sps._SystemStatusFlag : SystemStatusFlag.Off;
        }

        public static ACLineStatus GetACPowerStatus()
        {
            return GetSystemPowerStatus(sps) ? sps._ACLineStatus : ACLineStatus.Online;
        }

        public static bool IsBatterySavingMode => GetBatterySaverStatus() == SystemStatusFlag.On;

        /// <summary>Battery charge 0-100, or null when unknown/no battery.</summary>
        public static int? GetBatteryLifePercent()
        {
            if (!GetSystemPowerStatus(sps))
                return null;
            return sps._BatteryLifePercent == 255 ? (int?)null : sps._BatteryLifePercent;
        }

        public static bool IsCharging =>
            GetACPowerStatus() == ACLineStatus.Online;

        #region pinvoke

        [DllImport("Kernel32")]
        private static extern Boolean GetSystemPowerStatus(SystemPowerStatus sps);

        public enum ACLineStatus : byte
        {
            Offline = 0,
            Online = 1,
            Unknown = 255
        }

        public enum BatteryFlag : byte
        {
            High = 1,
            Low = 2,
            Critical = 4,
            Charging = 8,
            NoSystemBattery = 128,
            Unknown = 255
        }

        public enum SystemStatusFlag : byte
        {
            Off = 0, // Battery saver is off.
            On = 1 // Battery saver on. Save energy where possible.
        }

        // Fields must mirror their unmanaged counterparts, in order
        [StructLayout(LayoutKind.Sequential)]
        public class SystemPowerStatus
        {
            public ACLineStatus _ACLineStatus;
            public BatteryFlag _BatteryFlag;
            public Byte _BatteryLifePercent;
            public SystemStatusFlag _SystemStatusFlag;
            public Int32 _BatteryLifeTime;
            public Int32 _BatteryFullLifeTime;
        }

        #endregion //pinvoke
    }
}
