"use client";

import { useState, useCallback } from "react";
import {
  Copy,
  Check,
  RefreshCw,
  Key,
  AlertCircle,
  Shield,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  useCopy,
  WorkbenchShell,
  WorkbenchToolbar,
  WorkbenchPanel,
  WorkbenchAbout,
} from "@/components/workbench";

const charset = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  number: "0123456789",
  symbol: "!@#$%^&*()_+-=[]{}|;:',.<>/?`~",
};

function generatePassword(
  length: number,
  useLower: boolean,
  useUpper: boolean,
  useNumber: boolean,
  useSymbol: boolean
): string {
  let chars = "";
  if (useLower) chars += charset.lower;
  if (useUpper) chars += charset.upper;
  if (useNumber) chars += charset.number;
  if (useSymbol) chars += charset.symbol;
  if (!chars) return "";

  const array = new Uint32Array(length);
  crypto.getRandomValues(array);

  let password = "";
  for (let i = 0; i < length; i++) {
    password += chars[array[i] % chars.length];
  }
  return password;
}

function getPasswordStrength(
  password: string,
  length: number
): { label: string; color: string; bgColor: string; width: string; icon: typeof Shield } {
  if (!password)
    return { label: "No password", color: "text-muted-foreground", bgColor: "bg-muted", width: "0%", icon: Shield };

  let score = 0;
  if (length >= 12) score++;
  if (length >= 16) score++;
  if (length >= 20) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  if (score <= 3)
    return { label: "Weak", color: "text-red-500", bgColor: "bg-red-500", width: "33%", icon: ShieldAlert };
  if (score <= 5)
    return { label: "Medium", color: "text-yellow-500", bgColor: "bg-yellow-500", width: "66%", icon: Shield };
  return { label: "Strong", color: "text-emerald-500", bgColor: "bg-emerald-500", width: "100%", icon: ShieldCheck };
}

export default function PasswordGeneratorTool() {
  const [length, setLength] = useState(16);
  const [useLower, setUseLower] = useState(true);
  const [useUpper, setUseUpper] = useState(true);
  const [useNumber, setUseNumber] = useState(true);
  const [useSymbol, setUseSymbol] = useState(true);
  const [password, setPassword] = useState<string>(() => generatePassword(16, true, true, true, true));
  const [copied, copy] = useCopy(password);

  const generateAndSetPassword = useCallback(() => {
    const newPassword = generatePassword(length, useLower, useUpper, useNumber, useSymbol);
    setPassword(newPassword);
  }, [length, useLower, useUpper, useNumber, useSymbol]);

  const handleLengthChange = (value: number) => {
    setLength(value);
    setPassword(generatePassword(value, useLower, useUpper, useNumber, useSymbol));
  };

  const handleToggleLower = (value: boolean) => {
    setUseLower(value);
    setPassword(generatePassword(length, value, useUpper, useNumber, useSymbol));
  };

  const handleToggleUpper = (value: boolean) => {
    setUseUpper(value);
    setPassword(generatePassword(length, useLower, value, useNumber, useSymbol));
  };

  const handleToggleNumber = (value: boolean) => {
    setUseNumber(value);
    setPassword(generatePassword(length, useLower, useUpper, value, useSymbol));
  };

  const handleToggleSymbol = (value: boolean) => {
    setUseSymbol(value);
    setPassword(generatePassword(length, useLower, useUpper, useNumber, value));
  };

  const strength = getPasswordStrength(password, length);
  const StrengthIcon = strength.icon;
  const noOptionSelected = !useLower && !useUpper && !useNumber && !useSymbol;

  const charOptions = [
    { id: "lower", label: "Lowercase (a-z)", checked: useLower, onChange: handleToggleLower },
    { id: "upper", label: "Uppercase (A-Z)", checked: useUpper, onChange: handleToggleUpper },
    { id: "number", label: "Numbers (0-9)", checked: useNumber, onChange: handleToggleNumber },
    { id: "symbol", label: "Symbols (!@#$)", checked: useSymbol, onChange: handleToggleSymbol },
  ];

  return (
    <WorkbenchShell
      title="Password Generator"
      description="Generate secure random passwords with customizable length and character options"
      icon={Key}
      badges={
        <span className="flex items-center gap-1 rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
          <ShieldCheck className="size-3 text-[#c5030c]" />
          100% client-side
        </span>
      }
      toolbar={
        <WorkbenchToolbar
          right={
            <button
              type="button"
              onClick={generateAndSetPassword}
              title="Regenerate password"
              aria-label="Regenerate password"
              className="flex size-7 items-center justify-center rounded-md border border-border/60 bg-background text-foreground transition-colors hover:bg-muted"
            >
              <RefreshCw className="size-3.5" />
            </button>
          }
        />
      }
    >
      {/* Generated Password Display */}
      <WorkbenchPanel
        title="Generated Password"
        meta={password ? `${password.length} characters` : "No password"}
      >
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3">
          <span className="flex-1 select-all break-all font-mono text-base font-semibold tracking-wide sm:text-lg">
            {password || "—"}
          </span>
          <button
            type="button"
            onClick={() => void copy()}
            disabled={!password}
            title={copied ? "Copied!" : "Copy password"}
            aria-label={copied ? "Copied password" : "Copy password"}
            className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-background text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
          </button>
        </div>

        {/* Strength Meter */}
        {password && (
          <div className="mt-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Password Strength</span>
              <span className={`flex items-center gap-1 font-semibold ${strength.color}`}>
                <StrengthIcon className="size-3.5" />
                {strength.label}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full ${strength.bgColor} transition-all duration-300`}
                style={{ width: strength.width }}
              />
            </div>
          </div>
        )}
      </WorkbenchPanel>

      {/* Configuration */}
      <WorkbenchPanel title="Configuration">
        <div className="space-y-2.5">
          {/* Length Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password-length" className="text-xs font-medium">
                Password Length
              </Label>
              <Badge variant="secondary" className="h-5 font-mono text-[11px] tabular-nums">
                {length}
              </Badge>
            </div>
            <input
              id="password-length"
              type="range"
              min={4}
              max={64}
              value={length}
              onChange={(e) => handleLengthChange(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#c5030c] [&::-webkit-slider-thumb]:shadow-sm"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
              <span>4</span>
              <span>64</span>
            </div>
          </div>

          {/* Character Options */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Character Types</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {charOptions.map((option) => (
                <label
                  key={option.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border/60 bg-muted/20 px-2.5 py-1.5 transition-colors hover:bg-muted/40 has-[:checked]:border-[#c5030c]/30 has-[:checked]:bg-[#c5030c]/5"
                >
                  <input
                    type="checkbox"
                    checked={option.checked}
                    onChange={(e) => option.onChange(e.target.checked)}
                    className="size-4 rounded border-border accent-[#c5030c]"
                  />
                  <span className="text-[13px] font-medium">{option.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Warning */}
          {noOptionSelected && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-2.5 py-2">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              <span className="text-xs font-medium text-destructive">
                Select at least one character type to generate a password.
              </span>
            </div>
          )}
        </div>
      </WorkbenchPanel>

      <WorkbenchAbout
        title="About Password Security"
        columns={[
          [
            "Client-side",
            "Passwords are generated entirely in your browser using the Web Crypto API. No data is sent to any server.",
          ],
          [
            "Recommended Length",
            "Use at least 16 characters with a mix of all character types for strong security. Longer passwords are exponentially harder to crack.",
          ],
          [
            "Entropy",
            "Password strength depends on both length and character pool size. A 16-character password with all types has approximately 105 bits of entropy.",
          ],
          [
            "Best Practices",
            "Use a unique password for every account. Consider using a password manager to store and organize your credentials securely.",
          ],
        ]}
        badges={["Web Crypto API", "Client-side Only", "No Data Sent"]}
      />
    </WorkbenchShell>
  );
}
