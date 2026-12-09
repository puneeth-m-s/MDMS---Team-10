using System.Security.Cryptography;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
public interface IEmailSender
{
    /// <summary>Returns true when the mail server accepted the message.</summary>
    Task<bool> SendAsync(string to, string subject, string body);
}

public class SmtpEmailSender(IConfiguration config, ILogger<SmtpEmailSender> logger) : IEmailSender
{
    public async Task<bool> SendAsync(string to, string subject, string body)
    {
        try
        {
            var message = new MimeMessage();
            message.From.Add(MailboxAddress.Parse(config["Smtp:From"] ?? "MDMS <no-reply@mdms.local>"));
            message.To.Add(MailboxAddress.Parse(to));
            message.Subject = subject;
            message.Body = new TextPart("plain") { Text = body };

            using var client = new SmtpClient { Timeout = 10_000 };
            var security = config.GetValue("Smtp:UseSsl", false) ? SecureSocketOptions.StartTls : SecureSocketOptions.None;
            await client.ConnectAsync(config["Smtp:Host"] ?? "localhost", config.GetValue("Smtp:Port", 2525), security);

            var user = config["Smtp:User"];
            // if (!string.IsNullOrEmpty(user)) await client.AuthenticateAsync(user, config["Smtp:Password"]);
            if (!string.IsNullOrEmpty(user)) await client.AuthenticateAsync(user, config["Smtp:Password"] ?? "");

            await client.SendAsync(message);
            await client.DisconnectAsync(true);
            return true;
        }
        catch (Exception ex)
        {
            // The body holds a password, so it is never logged.
            logger.LogError(ex, "Could not send an email to {To}.", to);
            return false;
        }
    }
}

/// <summary>Temporary passwords and the welcome email text.</summary>
public static class Credentials
{
    // 12 characters with an uppercase letter, a lowercase letter and a digit (the app's password rules).
    public static string NewPassword()
    {
        const string upper = "ABCDEFGHJKLMNPQRSTUVWXYZ", lower = "abcdefghijkmnopqrstuvwxyz", digits = "23456789";
        var chars = new List<char> { Pick(upper), Pick(lower), Pick(digits) };
        while (chars.Count < 12) chars.Add(Pick(upper + lower + digits));
        for (var i = chars.Count - 1; i > 0; i--)
        {
            var j = RandomNumberGenerator.GetInt32(i + 1);
            (chars[i], chars[j]) = (chars[j], chars[i]);
        }
        return new string([.. chars]);
    }

    private static char Pick(string source) => source[RandomNumberGenerator.GetInt32(source.Length)];

    public static string WelcomeBody(string name, string email, string password, string loginUrl) =>
        $"""
        Hello {name},

        An account has been created for you on MDMS (Meter Data Management).

        Login email: {email}
        Temporary password: {password}

        Sign in here: {loginUrl}

        Please change this password after your first sign-in.
        """;
}