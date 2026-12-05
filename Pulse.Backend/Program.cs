
using System.Security.Cryptography;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<PulseService>();
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

app.UseCors();

app.MapGet("/", () => new
{
    application = "Pulse",
    status = "Backend running"
});

app.MapPost("/auth/otp/request",
    (PhoneRequest request, PulseService service) =>
    {
        if (request.Phone != PulseService.CallerPhone)
            return Results.BadRequest(new { message = "Unknown phone number" });

        var code = service.RequestOtp();

        return Results.Ok(new
        {
            message = "Mock OTP generated",
            devCode = app.Environment.IsDevelopment() ? code : null
        });
    });

app.MapPost("/auth/otp/verify",
    (OtpRequest request, PulseService service) =>
    {
        var token = service.VerifyOtp(request.Phone, request.Code);

        return token == null
            ? Results.BadRequest(new { message = "Invalid or expired OTP" })
            : Results.Ok(new { token });
    });

app.MapGet("/wallet",
    (HttpContext context, PulseService service) =>
    {
        if (!service.IsAuthorized(context))
            return Results.Unauthorized();

        return Results.Ok(new { balance = service.GetBalance() });
    });

app.MapPost("/wallet/topups",
    (HttpContext context, TopupRequest request, PulseService service) =>
    {
        if (!service.IsAuthorized(context))
            return Results.Unauthorized();

        if (request.Amount <= 0 || request.Amount > 1000)
            return Results.BadRequest(new { message = "Invalid amount" });

        return Results.Ok(new
        {
            balance = service.TopUp(request.Amount)
        });
    });

app.MapGet("/listeners",
    (HttpContext context, PulseService service) =>
    {
        if (!service.IsAuthorized(context))
            return Results.Unauthorized();

        return Results.Ok(new[]
        {
        new { id = "asha", name = "Asha", ratePerMinute = 1 }
    });
    });

app.MapPost("/calls",
    (HttpContext context, StartCallRequest request, PulseService service) =>
    {
        if (!service.IsAuthorized(context))
            return Results.Unauthorized();

        if (request.ListenerId != "asha")
            return Results.BadRequest(new { message = "Listener not found" });

        var call = service.StartCall();

        return call == null
            ? Results.BadRequest(new { message = "Insufficient balance" })
            : Results.Ok(call);
    });

app.MapPost("/calls/{id}/heartbeat",
    (string id, HttpContext context, PulseService service) =>
    {
        if (!service.IsAuthorized(context))
            return Results.Unauthorized();

        var call = service.UpdateCall(id, false);

        return call == null
            ? Results.NotFound()
            : Results.Ok(call);
    });

app.MapPost("/calls/{id}/end",
    (string id, HttpContext context, PulseService service) =>
    {
        if (!service.IsAuthorized(context))
            return Results.Unauthorized();

        var call = service.UpdateCall(id, true);

        return call == null
            ? Results.NotFound()
            : Results.Ok(call);
    });

app.Run();

public record PhoneRequest(string Phone);
public record OtpRequest(string Phone, string Code);
public record TopupRequest(int Amount);
public record StartCallRequest(string ListenerId);

public record CallSnapshot(
    string Id,
    string ListenerName,
    string Status,
    int ElapsedSeconds,
    int ChargedAmount,
    int Balance,
    string? EndReason
);

public class PulseService
{
    public const string CallerPhone = "+910000000001";

    private readonly object gate = new();
    private readonly TimeProvider clock;

    private string? otp;
    private DateTimeOffset otpExpiry;
    private string? token;
    private int balance;

    private CallSession? activeCall;
    private readonly Dictionary<string, CallSession> calls = new();

    public PulseService() : this(TimeProvider.System) { }

    public PulseService(TimeProvider clock)
    {
        this.clock = clock;
    }

    public string RequestOtp()
    {
        lock (gate)
        {
            otp = RandomNumberGenerator
                .GetInt32(100000, 1000000).ToString();

            otpExpiry = clock.GetUtcNow().AddMinutes(5);

            return otp;
        }
    }

    public string? VerifyOtp(string phone, string code)
    {
        lock (gate)
        {
            if (phone != CallerPhone ||
                otp == null ||
                code != otp ||
                clock.GetUtcNow() >= otpExpiry)
                return null;

            otp = null;
            token = Convert.ToHexString(
                RandomNumberGenerator.GetBytes(32));

            return token;
        }
    }

    public bool IsAuthorized(HttpContext context)
    {
        lock (gate)
        {
            return token != null &&
                context.Request.Headers.Authorization.ToString()
                    == $"Bearer {token}";
        }
    }

    public int GetBalance()
    {
        lock (gate)
        {
            return balance;
        }
    }

    public int TopUp(int amount)
    {
        lock (gate)
        {
            if (amount <= 0 || amount > 1000)
                throw new ArgumentOutOfRangeException(nameof(amount));

            balance = checked(balance + amount);
            return balance;
        }
    }

    public CallSnapshot? StartCall()
    {
        lock (gate)
        {
            if (activeCall != null && activeCall.EndedAt == null)
            {
                ApplyBilling(activeCall);

                if (activeCall.EndedAt == null)
                    return Snapshot(activeCall);
            }

            if (balance < 1)
                return null;

            var call = new CallSession
            {
                Id = Guid.NewGuid().ToString(),
                StartedAt = clock.GetUtcNow()
            };

            activeCall = call;
            calls.Add(call.Id, call);

            ApplyBilling(call);

            return Snapshot(call);
        }
    }

    public CallSnapshot? UpdateCall(string id, bool end)
    {
        lock (gate)
        {
            if (!calls.TryGetValue(id, out var call))
                return null;

            if (call.EndedAt == null)
            {
                ApplyBilling(call);

                if (end && call.EndedAt == null)
                {
                    call.EndedAt = clock.GetUtcNow();
                    call.EndReason = "user_ended";
                }
            }

            return Snapshot(call);
        }
    }

    private void ApplyBilling(CallSession call)
    {
        if (call.EndedAt != null)
            return;

        var now = clock.GetUtcNow();

        var elapsed = Math.Max(
            0, (now - call.StartedAt).TotalSeconds);

        int requiredMinutes = Math.Max(
            1, (int)Math.Ceiling(elapsed / 60.0));

        while (call.ChargedAmount < requiredMinutes && balance > 0)
        {
            balance--;
            call.ChargedAmount++;
        }

        if (balance == 0)
        {
            call.EndedAt = now;
            call.EndReason = "zero_balance";
        }
    }

    private CallSnapshot Snapshot(CallSession call)
    {
        var end = call.EndedAt ?? clock.GetUtcNow();

        return new CallSnapshot(
            call.Id,
            "Asha",
            call.EndedAt == null ? "connected" : "ended",
            Math.Max(0, (int)(end - call.StartedAt).TotalSeconds),
            call.ChargedAmount,
            balance,
            call.EndReason
        );
    }

    private class CallSession
    {
        public string Id { get; set; } = "";
        public DateTimeOffset StartedAt { get; set; }
        public DateTimeOffset? EndedAt { get; set; }
        public int ChargedAmount { get; set; }
        public string? EndReason { get; set; }
    }
}
