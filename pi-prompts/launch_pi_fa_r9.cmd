@echo off
REM Pi launcher FA-r9 (FORT APOCALYPSE mobile layout) - ceo 09.12.2026
title Pi FA-r9: FORT APOCALYPSE mobile layout
cd /d C:\Users\Golem\_Hermes\projects\fort-apocalypse
set PI_WITH_CACHE=1

echo ============================================================
echo  Pi FA-r9  (Spielfeld fuellt Schirm, D-Pad sichtbar, Hilfe hinter ⓘ)
echo  Repo fort-apocalypse - Brain BEAST iq3_s - Budget: 60 minutes.
echo  Prompt: pi-prompts\pi_prompt_fa_r9_20261209.txt
echo  Commit subject starts with FA-r9, no push.
echo ============================================================
echo.
%APPDATA%\npm\pi.cmd -a --thinking medium --model iq3_s "Read the file pi-prompts\pi_prompt_fa_r9_20261209.txt in the current project. It is your full work order for round FA-r9. Execute it exactly and completely: verify every gate it lists, quote the real outputs in the final report, and do not stop before the FA-r9 commit has landed."
echo.
echo ============ Pi FA-r9 BEENDET ============
pause
