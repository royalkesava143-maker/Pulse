# Pulse - Mobile + Backend Engineering Assessment

Assessment ID: KNV-ENG-2026-001
Chosen Track: React Native with Expo

## Overview

Pulse is a simulated paid audio-call application that allows
a caller to connect with a listener using wallet credits.

Audio is mocked. No real audio streaming, SMS, or payment
services are integrated.

The backend is the source of truth for wallet balance,
call status, and billing.

## Technology Stack

- Backend: C#, ASP.NET Core Web API, .NET 11
- Mobile: React Native, Expo SDK 58, JavaScript
- Storage: In-memory
- Authentication: Mock OTP and Bearer Token
- Testing: xUnit

## Features

- Mock OTP authentication with five-minute expiry
- Authenticated wallet balance
- Mock wallet top-up
- Seeded listener named Asha
- Simulated audio calls
- Server-controlled per-minute billing
- Heartbeat every 15 seconds
- Duplicate heartbeat protection
- Double-start protection
- Manual call termination
- Automatic termination at zero balance

## Project Structure

    Pulse/
      Pulse.Backend/
      Pulse.Tests/
      pulse-mobile/
      README.md
      NOTES.md

## Prerequisites

- .NET 11 SDK
- Node.js and npm
- Expo Go on an Android device
- Computer and mobile device on the same network

## Running the Backend

From the repository root:

    dotnet restore Pulse.Backend/Pulse.Backend.csproj

    dotnet run --project Pulse.Backend/Pulse.Backend.csproj --no-launch-profile -- --urls http://0.0.0.0:5000 --environment Development

The backend runs on port 5000.

## Running the Mobile Application

Open a separate terminal:

    cd pulse-mobile
    npm install

Create a .env file inside pulse-mobile:

    EXPO_PUBLIC_API_URL=http://YOUR_COMPUTER_IP:5000

Replace YOUR_COMPUTER_IP with the LAN IPv4 address of
the computer running the backend.

On Windows, use ipconfig to find the IPv4 address.

Start Expo:

    npx expo start --lan

On Windows PowerShell, npm.cmd and npx.cmd can also be used.

Scan the QR code using Expo Go.

## Test Account

- Caller phone: +910000000001
- OTP: Generated dynamically and displayed in development mode
- Initial wallet balance: INR 0
- Listener: Asha
- Billing rate: INR 1 per started minute

## Demo Workflow

1. Open the mobile application.
2. Request the mock OTP.
3. Enter the displayed development OTP.
4. Verify and log in.
5. Select Mock Top-up to add INR 5.
6. Start an audio call with Asha.
7. Observe the server-controlled balance and call timer.
8. End the call manually or allow automatic termination.

## Billing Design

The first minute is debited immediately on connection.

Each subsequent started minute costs INR 1.

A 61-second call costs INR 2.

Repeated heartbeats within the same billing minute do not
produce duplicate charges.

The call automatically ends when the wallet reaches zero
during server-side billing processing.

The mobile timer is synchronized with server responses.
The client does not calculate billing charges.

## API Endpoints

| Method | Endpoint | Request Body |
|--------|----------|--------------|
| GET | / | None |
| POST | /auth/otp/request | phone |
| POST | /auth/otp/verify | phone, code |
| GET | /wallet | None |
| POST | /wallet/topups | amount |
| GET | /listeners | None |
| POST | /calls | listenerId |
| POST | /calls/{id}/heartbeat | None |
| POST | /calls/{id}/end | None |

Wallet, listener, and call endpoints require:

    Authorization: Bearer YOUR_TOKEN

The start-call request uses listenerId instead of listener_id.

## Running Automated Tests

From the repository root:

    dotnet test Pulse.Tests/Pulse.Tests.csproj

Five automated tests cover:

1. Duplicate heartbeat protection.
2. Automatic termination at zero balance without extra debit.
3. Correct billing for a 61-second call.
4. Prevention of calls with zero initial balance.
5. Double-start protection.

Local test result: 5 passed, 0 failed, 0 skipped.

## Limitations

- Data is stored in memory and resets on backend restart.
- The application is designed for a single seeded caller.
- Audio, SMS, and payments are simulated.
- Billing updates are processed on server requests.
- Background billing and production session recovery are
  outside the scope of this assessment.
- The local development API uses HTTP.
- The current npm audit reports three moderate vulnerabilities.
  Forced dependency upgrades were avoided to preserve Expo
  SDK compatibility.

