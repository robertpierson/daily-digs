' Starts the Daily Digs home AI bridge at login with no window. Put a shortcut to it in shell:startup.
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "cmd /c node """ & dir & "\bridge.js"" > ""%USERPROFILE%\dd-ai\bridge.log"" 2>&1", 0, False
