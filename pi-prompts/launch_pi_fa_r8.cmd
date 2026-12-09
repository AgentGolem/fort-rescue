@echo off
REM Pi launcher FA-r8 (FORT APOCALYPSE tuning: frontWindow 0.35 -> 0.15) - ceo 09.12.2026
title Pi FA-r8: FORT APOCALYPSE frontWindow 0.15s
cd /d C:\Users\Golem\_Hermes\projects\fort-apocalypse
set PI_WITH_CACHE=1

echo ============================================================
echo  Pi FA-r8  (Front-Fenster 0.35s -> 0.15s, Test liest Config)
echo  Repo fort-apocalypse - Brain BEAST iq3_s - Budget: 30 minutes.
echo  Prompt: pi-prompts\pi_prompt_fa_r8_20261209.txt
echo  Commit subject starts with FA-r8, no push.
echo ============================================================
echo.
%APPDATA%\npm\pi.cmd -a --thinking medium --model iq3_s "Read the file pi-prompts\pi_prompt_fa_r8_20261209.txt in the current project. It is your full work order for round FA-r8. Execute it exactly and completely: verify every gate it lists, quote the real outputs in the final report, and do not stop before the FA-r8 commit has landed."
echo.
echo ============ Pi FA-r8 BEENDET ============
pause
