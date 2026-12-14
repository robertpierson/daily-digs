' Opens the Daily Digs admin window (the desktop icon runs this). No console window.
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "node """ & dir & "\server.js""", 0, False
