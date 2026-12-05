using Xunit;

public class BillingTests
{
    [Fact]
    public void DoubleHeartbeatInSameMinute_ChargesOnlyOnce()
    {
        var clock = new TestClock();
        var service = new PulseService(clock);

        service.TopUp(5);
        var call = service.StartCall()!;

        clock.Advance(15);
        service.UpdateCall(call.Id, false);

        clock.Advance(15);
        var result = service.UpdateCall(call.Id, false)!;

        Assert.Equal(1, result.ChargedAmount);
        Assert.Equal(4, result.Balance);
        Assert.Equal("connected", result.Status);
    }

    [Fact]
    public void ZeroBalance_AutoEndsWithoutExtraDebit()
    {
        var clock = new TestClock();
        var service = new PulseService(clock);

        service.TopUp(2);
        var call = service.StartCall()!;

        clock.Advance(61);
        var result = service.UpdateCall(call.Id, false)!;

        Assert.Equal("ended", result.Status);
        Assert.Equal("zero_balance", result.EndReason);
        Assert.Equal(0, result.Balance);
        Assert.Equal(2, result.ChargedAmount);

        clock.Advance(60);
        var repeated = service.UpdateCall(call.Id, false)!;

        Assert.Equal(0, repeated.Balance);
        Assert.Equal(2, repeated.ChargedAmount);
    }

    [Fact]
    public void SixtyOneSecondCall_ChargesTwoRupees()
    {
        var clock = new TestClock();
        var service = new PulseService(clock);

        service.TopUp(5);
        var call = service.StartCall()!;

        clock.Advance(61);
        var result = service.UpdateCall(call.Id, true)!;

        Assert.Equal(2, result.ChargedAmount);
        Assert.Equal(3, result.Balance);
        Assert.Equal("ended", result.Status);
    }

    [Fact]
    public void ZeroInitialBalance_PreventsCall()
    {
        var service = new PulseService();

        Assert.Null(service.StartCall());
        Assert.Equal(0, service.GetBalance());
    }

    [Fact]
    public void DoubleStart_DoesNotChargeTwice()
    {
        var clock = new TestClock();
        var service = new PulseService(clock);

        service.TopUp(5);

        var first = service.StartCall()!;
        var second = service.StartCall()!;

        Assert.Equal(first.Id, second.Id);
        Assert.Equal(1, second.ChargedAmount);
        Assert.Equal(4, second.Balance);
    }

    private sealed class TestClock : TimeProvider
    {
        private DateTimeOffset now =
            DateTimeOffset.UtcNow;

        public override DateTimeOffset GetUtcNow()
        {
            return now;
        }

        public void Advance(int seconds)
        {
            now = now.AddSeconds(seconds);
        }
    }
}