# Engineering Notes

## Key Design Decisions

### Technology Selection

ASP.NET Core was selected for the backend and React Native
with Expo for the mobile client to keep implementation
compact and easy to run.

### Server as the Source of Truth

Wallet balance, call status, elapsed time snapshots, and
billing charges are managed by the backend.

The mobile client displays server responses and interpolates
the elapsed-time display between server updates.

### Billing Strategy

The first minute is charged immediately on connection.
Subsequent charges are based on the number of started minutes.

The server tracks the amount already charged to prevent
duplicate billing from repeated heartbeats.

Calls are terminated when the wallet reaches zero during
billing processing.

### Concurrency and Duplicate Protection

A synchronization lock protects shared backend state.

An existing active call is returned for duplicate start
requests while it remains connected.

Client-side action and heartbeat locks reduce overlapping
requests and accidental double taps.

### Authentication

A cryptographically generated mock OTP expires after five
minutes. Successful verification issues a random bearer token.

The mock OTP is exposed only in the development environment.

### Testing Strategy

TimeProvider is injected into the billing service so automated
tests can simulate elapsed time without real waiting.

Five xUnit tests were executed successfully.

Manual mobile testing verified OTP login, wallet top-up,
manual call termination, and automatic termination.

### Storage

In-memory storage was selected to keep the assessment small.
Persistent storage and multi-user scaling are future improvements.

### AI-Assisted Development

AI tools were used to assist with implementation, debugging,
documentation, and test development.

During development, the original React Native SafeAreaView
usage produced a deprecation warning. The implementation was
updated to use react-native-safe-area-context.

The application was restarted and manually verified after
the change. The warning no longer appeared in the new logs.

### Future Improvements

- Persistent database storage
- Multi-user support
- Production-grade authentication and HTTPS
- Request timeouts and improved session recovery
- Background call monitoring
- Dependency security updates

