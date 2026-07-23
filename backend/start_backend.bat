@echo off
py -m uvicorn server:app --host 0.0.0.0 --port 8001
