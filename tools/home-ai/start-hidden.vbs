' Starts the Daily Digs home AI bridge at login with no window, and starts it again if it ever stops. Put a shortcut to it in shell:startup.
' To turn it off: end wscript.exe in Task Manager, then node.exe.
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
Do
  sh.Run "cmd /c node """ & dir & "\bridge.js"" >> ""%USERPROFILE%\dd-ai\bridge.log"" 2>&1", 0, True
  WScript.Sleep 10000
Loop
