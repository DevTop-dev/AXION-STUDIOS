// Goes into the game: without the launcher (without a valid ticket) the game quits.
// `npm run keys` prints the X and Y values. (Not compiled or tested in this package.)
using System;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

public static class LaunchTicket
{
    const string X = "PUT-X-HERE";
    const string Y = "PUT-Y-HERE";

    static byte[] B64(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }

    public static bool IsValid(string gameSlug)
    {
        try
        {
            var parts = Environment.GetEnvironmentVariable("AXION_TICKET").Split('.');
            var key = new ECParameters { Curve = ECCurve.NamedCurves.nistP256, Q = new ECPoint { X = B64(X), Y = B64(Y) } };
            using (var ec = ECDsa.Create(key))
            {
                if (!ec.VerifyData(Encoding.ASCII.GetBytes(parts[0] + "." + parts[1]), B64(parts[2]), HashAlgorithmName.SHA256)) return false;
            }
            var json = Encoding.UTF8.GetString(B64(parts[1]));
            var exp = long.Parse(Regex.Match(json, "\"exp\":(\\d+)").Groups[1].Value);
            return json.Contains("\"game\":\"" + gameSlug + "\"") && DateTimeOffset.UtcNow.ToUnixTimeSeconds() < exp;
        }
        catch { return false; }
    }
}
// On startup:  if (!LaunchTicket.IsValid("your-game-slug")) { Application.Quit(); }
