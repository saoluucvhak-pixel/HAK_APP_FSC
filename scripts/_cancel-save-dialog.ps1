param([int]$AppProcessId)

$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class SaveDialog {
    public delegate bool Visit(IntPtr window, IntPtr state);
    [DllImport("user32.dll")] public static extern bool EnumWindows(Visit visit, IntPtr state);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr window, uint flag);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr window, StringBuilder text, int max);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr window, StringBuilder text, int max);
    [DllImport("user32.dll", SetLastError=true)] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
    public static string VisibleWindows = "";

    public static bool Cancel(uint process) {
        bool clicked = false;
        var windows = new List<string>();
        EnumWindows((hwnd, state) => {
            if (!IsWindowVisible(hwnd)) return true;
            uint pid, owner = 0;
            GetWindowThreadProcessId(hwnd, out pid);
            IntPtr rootOwner = GetAncestor(hwnd, 3); // GA_ROOTOWNER
            if (rootOwner != IntPtr.Zero) GetWindowThreadProcessId(rootOwner, out owner);
            var text = new StringBuilder(128);
            var kind = new StringBuilder(128);
            GetWindowText(hwnd, text, text.Capacity);
            GetClassName(hwnd, kind, kind.Capacity);
            string title = text.ToString();
            bool ours = process == pid || process == owner;
            if (ours || (kind.ToString() == "#32770" && title.Length > 0))
                windows.Add(pid + "/" + owner + " " + kind + " " + title);
            if (!ours || kind.ToString() != "#32770") return true;
            if (title != "L\u01b0u file" && title != "Save As" && title != "Save File") return true;
            clicked = PostMessage(hwnd, 0x0111, new IntPtr(2), IntPtr.Zero); // WM_COMMAND, IDCANCEL
            return false;
        }, IntPtr.Zero);
        VisibleWindows = String.Join(Environment.NewLine, windows);
        return clicked;
    }
}
'@
$end = [DateTime]::UtcNow.AddSeconds(35)
$observed = @{}
do {
    if ([SaveDialog]::Cancel($AppProcessId)) { exit 0 }
    $observed[[SaveDialog]::VisibleWindows] = $true
    Start-Sleep -Milliseconds 200
} while ([DateTime]::UtcNow -lt $end)
Write-Output ($observed.Keys -join [Environment]::NewLine)
throw 'The native Windows Save dialog did not appear.'
