@echo off
REM Pi launcher FA-r7 (FORT APOCALYPSE aim model: auto look left/front/right) - ceo 09.12.2026
REM Form: bewaehrter Web-Runden-Launcher (pi.cmd -a --thinking medium --model iq3_s, kein -p, kein --mode text).
title Pi FA-r7: FORT APOCALYPSE auto view left/front/right
cd /d C:\Users\Golem\_Hermes\projects\fort-apocalypse
set PI_WITH_CACHE=1

echo ============================================================
echo  Pi FA-r7  (Blick-Modell links/vorne/rechts automatisch, Schuss aus Mitte)
echo  Repo fort-apocalypse - Brain BEAST iq3_s - Budget: 60 minutes.
echo  Prompt: pi-prompts\pi_prompt_fa_r7_20261209.txt
echo  Clean-room remake - original JS, reference src ist nur Lesestoff.
echo  Commit subject starts with FA-r7, no push.
echo ============================================================
echo.
%APPDATA%\npm\pi.cmd -a --thinking medium --model iq3_s "Read the file pi-prompts\pi_prompt_fa_r7_20261209.txt in the current project. It is your full work order for round FA-r7. Execute it exactly and completely: verify every gate it lists, quote the real outputs in the final report, and do not stop before the FA-r7 commit has landed."
echo.
echo ============ Pi FA-r7 BEENDET ============
pause
