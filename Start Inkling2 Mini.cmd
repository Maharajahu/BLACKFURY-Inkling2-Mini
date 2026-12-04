@echo off
python -B "%~dp0serve.py" %*
exit /b %errorlevel%
