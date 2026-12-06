@echo off
rem 用 Windows 自带的 .NET Framework 编译器，不需要装 Visual Studio
cd /d %~dp0
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /codepage:65001 /target:winexe /optimize+ /out:LiquidGlass.exe /r:System.Windows.Forms.dll /r:System.Drawing.dll LiquidGlass.cs
