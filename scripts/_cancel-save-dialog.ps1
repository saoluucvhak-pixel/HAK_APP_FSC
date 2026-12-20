param([int]$AppProcessId)

$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class SaveDialog {
    public delegate bool Visit(IntPtr window, IntPtr state);
    [DllImport("user32.dll")] public static extern bool EnumWindows(Visit visit, IntPtr state);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr window, StringBuilder text, int max);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr window, StringBuilder text, int max);
    [DllImport("user32.dll", SetLastError=true)] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    public static bool Cancel(uint process) {
        bool clicked = false;
        EnumWindows((hwnd, state) => {
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (process != pid || !IsWindowVisible(hwnd)) return true;
            var text = new StringBuilder(128);
            var kind = new StringBuilder(128);
            GetWindowText(hwnd, text, text.Capacity);
            GetClassName(hwnd, kind, kind.Capacity);
            if (kind.ToString() != "#32770" || text.ToString() != "L\u01b0u file") return true;
            clicked = PostMessage(hwnd, 0x0111, new IntPtr(2), IntPtr.Zero); // WM_COMMAND, IDCANCEL
            return false;
        }, IntPtr.Zero);
        return clicked;
    }
}
'@
$end = [DateTime]::UtcNow.AddSeconds(40)
do {
    if ([SaveDialog]::Cancel($AppProcessId)) { exit 0 }
    Start-Sleep -Milliseconds 200
} while ([DateTime]::UtcNow -lt $end)
throw 'The native Windows Save dialog did not appear.'
