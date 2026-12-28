@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Eat the Earth - Co-op
pushd "%~dp0" || goto folder_error
if not exist "server.cjs" goto files_missing
if not exist "The Earth Is Cake - True Scale.html" goto files_missing

set "NODE_EXE="
for %%N in (node.exe) do set "NODE_EXE=%%~$PATH:N"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE goto node_missing
"%NODE_EXE%" "server.cjs" --lan --open
set "STATUS=%ERRORLEVEL%"
popd
if "%STATUS%"=="0" exit /b 0
if "%STATUS%"=="-1073741510" exit /b 0
echo Could not start co-op. Check the message above.
pause
exit /b 1

:node_missing
echo The host needs Node.js to run co-op. You can still open the HTML file to play solo.
goto failed

:files_missing
echo Unzip the whole Play Together folder and keep its files together.
:failed
popd
pause
exit /b 1

:folder_error
echo Could not open the game folder.
pause
exit /b 1
