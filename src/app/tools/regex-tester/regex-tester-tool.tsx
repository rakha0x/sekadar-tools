"use client";

import { useState, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  BookOpen,
  TextSearch,
  ShieldCheck,
} from "lucide-react";
import {
  useCopy,
  WorkbenchShell,
  WorkbenchToolbar,
  WorkbenchPanel,
} from "@/components/workbench";

const REGEX_EXAMPLES = [
  {
    name: "Email Address",
    pattern: "\\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}\\b",
    flags: "g",
    testString: "Contact us at support@example.com or sales@test-domain.co.uk.\nInvalid: user@domain, @missing.com, user@.com",
  },
  {
    name: "URL",
    pattern: "https?:\\/\\/(www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b([-a-zA-Z0-9()@:%_\\+.~#?&//=]*)",
    flags: "g",
    testString: "Check out https://github.com and http://www.example.org/path?q=123\nInvalid: ftp://server, http//broken",
  },
  {
    name: "Phone Number (E.164)",
    pattern: "^\\+?[1-9]\\d{1,14}$",
    flags: "gm",
    testString: "+1234567890\n+447123456789\n12345\n001234567 (invalid E.164)\n+1 234 567 890 (invalid, spaces not allowed)",
  },
  {
    name: "Date (YYYY-MM-DD)",
    pattern: "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$",
    flags: "gm",
    testString: "2023-12-31\n2024-02-29\n2023-13-01 (invalid month)\n2023-04-31 (invalid day)",
  },
  {
    name: "Hex Color",
    pattern: "^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$",
    flags: "gm",
    testString: "#FFFFFF\n#000\n#1A2b3C\n#FF (invalid)\n#12345G (invalid letter)\n123456 (missing #)",
  }
];

export function RegexTesterTool() {
  const [pattern, setPattern] = useState("");
  const [flags, setFlags] = useState("g");
  const [testString, setTestString] = useState("");

  const [copied, copy] = useCopy(`/${pattern}/${flags}`);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    if (textareaRef.current && highlightRef.current) {
      highlightRef.current.scrollTop = textareaRef.current.scrollTop;
      highlightRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  const toggleFlag = (flag: string) => {
    if (flags.includes(flag)) {
      setFlags(flags.replace(flag, ""));
    } else {
      setFlags(flags + flag);
    }
  };

  const regexResult = useMemo(() => {
    if (!pattern) return { regex: null, error: null, matches: [] };

    try {
      const regex = new RegExp(pattern, flags);
      const matches = [];
      let match;

      // We need to clone the regex to avoid mutating lastIndex for the caller
      const searchRegex = new RegExp(pattern, flags);

      if (searchRegex.global) {
        let count = 0;
        // prevent infinite loop for zero-width matches
        while ((match = searchRegex.exec(testString)) !== null && count < 5000) {
          if (match.index === searchRegex.lastIndex) {
            searchRegex.lastIndex++;
          }
          matches.push({
            index: match.index,
            0: match[0],
            groups: match.slice(1)
          });
          count++;
        }
      } else {
        match = searchRegex.exec(testString);
        if (match) {
          matches.push({
            index: match.index,
            0: match[0],
            groups: match.slice(1)
          });
        }
      }

      return { regex, error: null, matches };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      return { regex: null, error: errorMessage, matches: [] };
    }
  }, [pattern, flags, testString]);

  const loadExample = (example: typeof REGEX_EXAMPLES[0]) => {
    setPattern(example.pattern);
    setFlags(example.flags);
    setTestString(example.testString);
  };

  const renderHighlightedText = () => {
    if (!testString) return null;
    if (regexResult.error || !regexResult.regex || regexResult.matches.length === 0) {
      return <>{testString}</>;
    }

    const elements = [];
    let lastIndex = 0;

    for (let i = 0; i < regexResult.matches.length; i++) {
      const match = regexResult.matches[i];
      const matchLength = match[0].length;

      // Skip empty matches that don't advance the index to prevent rendering issues
      if (matchLength === 0) continue;

      // Add text before the match
      if (match.index > lastIndex) {
        elements.push(
          <span key={`text-${i}`} className="whitespace-pre-wrap">
            {testString.substring(lastIndex, match.index)}
          </span>
        );
      }

      // Add the matched text
      elements.push(
        <span
          key={`match-${i}`}
          className={`whitespace-pre-wrap rounded px-0.5 ${i % 2 === 0
              ? "bg-[#c5030c]/30 text-[#c5030c] dark:text-[#c5030c]"
              : "bg-[#c5030c]/30 text-[#c5030c] dark:text-[#c5030c]"
            }`}
        >
          {testString.substring(match.index, match.index + matchLength)}
        </span>
      );

      lastIndex = match.index + matchLength;
    }

    // Add remaining text after the last match
    if (lastIndex < testString.length) {
      elements.push(
        <span key="text-end" className="whitespace-pre-wrap">
          {testString.substring(lastIndex)}
        </span>
      );
    }

    return <>{elements}</>;
  };

  const matchCount = regexResult.matches.length;

  return (
    <WorkbenchShell
      title="Regex Tester"
      description="Test and debug your regular expressions with real-time highlighting."
      icon={TextSearch}
      badges={
        <span className="flex items-center gap-1 rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
          <ShieldCheck className="size-3 text-[#c5030c]" />
          100% client-side
        </span>
      }
      toolbar={
        <WorkbenchToolbar
          left={
            <span className="text-xs font-medium text-muted-foreground">
              {matchCount} match{matchCount === 1 ? "" : "es"}
            </span>
          }
          right={
            <button
              type="button"
              onClick={() => void copy()}
              title={copied ? "Copied!" : "Copy Regex"}
              aria-label={copied ? "Copied regex" : "Copy regex"}
              className="flex size-7 items-center justify-center rounded-md border border-border/60 bg-background text-foreground transition-colors hover:bg-muted"
            >
              {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
            </button>
          }
        />
      }
    >
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-8">
          {/* Pattern row + flags + valid/error strip */}
          <WorkbenchPanel title="Pattern">
            <div className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex flex-1 items-center">
                  <span className="absolute left-2.5 font-mono text-sm font-bold text-muted-foreground">/</span>
                  <Input
                    value={pattern}
                    onChange={(e) => setPattern(e.target.value)}
                    placeholder="Enter regex pattern (e.g. \b\w+\b)"
                    className="h-9 rounded-lg pl-7 pr-7 font-mono text-sm"
                  />
                  <span className="absolute right-2.5 font-mono text-sm font-bold text-muted-foreground">/</span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {[
                    { id: "g", label: "Global", desc: "Don't return after first match" },
                    { id: "i", label: "Case Insensitive", desc: "Case insensitive match" },
                    { id: "m", label: "Multiline", desc: "^ and $ match start/end of line" },
                  ].map((flag) => (
                    <button
                      key={flag.id}
                      onClick={() => toggleFlag(flag.id)}
                      title={flag.desc}
                      aria-label={flag.label}
                      aria-pressed={flags.includes(flag.id)}
                      className={`size-7 rounded-md border font-mono text-sm transition-colors ${flags.includes(flag.id)
                        ? "border-[#c5030c]/30 bg-[#c5030c] font-bold text-white"
                        : "border-border/60 bg-background text-muted-foreground hover:bg-muted"
                        }`}
                    >
                      {flag.id}
                    </button>
                  ))}
                </div>
              </div>

              {regexResult.error ? (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span className="truncate">{regexResult.error}</span>
                </div>
              ) : pattern ? (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5 shrink-0" />
                  <span>Valid expression</span>
                </div>
              ) : null}
            </div>
          </WorkbenchPanel>

          {/* Test string with highlight overlay (kept identical) */}
          <WorkbenchPanel
            title="Test String"
            meta={`${matchCount} match${matchCount === 1 ? "" : "es"}`}
          >
            <div className="relative">
              <div
                ref={highlightRef}
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg border border-transparent bg-background px-2.5 py-2 break-words whitespace-pre-wrap font-mono text-base md:text-sm"
                aria-hidden="true"
              >
                {renderHighlightedText()}
              </div>
              <Textarea
                ref={textareaRef}
                value={testString}
                onChange={(e) => setTestString(e.target.value)}
                onScroll={handleScroll}
                placeholder="Enter string to test your regex against..."
                className="relative z-10 min-h-[140px] bg-transparent font-mono text-base text-transparent caret-foreground resize-y md:min-h-[180px] md:text-sm"
                spellCheck={false}
              />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Matches are highlighted in alternating colors.
            </p>
          </WorkbenchPanel>
        </div>

        <div className="grid gap-3 lg:col-span-4">
          {/* Examples */}
          <WorkbenchPanel title="Examples">
            <div className="flex flex-wrap gap-1.5">
              {REGEX_EXAMPLES.map((example) => (
                <Button
                  key={example.name}
                  variant="outline"
                  size="sm"
                  onClick={() => loadExample(example)}
                  className="h-7 rounded-lg px-2.5 text-xs"
                >
                  {example.name}
                </Button>
              ))}
            </div>
          </WorkbenchPanel>

          {/* Cheatsheet — collapsible to save space */}
          <WorkbenchPanel title="Cheatsheet">
            <details className="group">
              <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground select-none hover:text-foreground">
                <BookOpen className="size-3.5 text-[#c5030c]" />
                Expand reference
                <span className="ml-auto text-[10px] text-muted-foreground/60 transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-2.5 space-y-2.5 text-xs leading-relaxed">
                <div>
                  <h4 className="mb-1 font-medium text-foreground/80">Character Classes</h4>
                  <ul className="space-y-1 text-muted-foreground">
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">.</code> <span>Any character except newline</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">\w</code> <span>Word character (a-zA-Z0-9_)</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">\d</code> <span>Digit (0-9)</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">\s</code> <span>Whitespace (space, tab, etc)</span></li>
                  </ul>
                </div>

                <div>
                  <h4 className="mb-1 font-medium text-foreground/80">Anchors</h4>
                  <ul className="space-y-1 text-muted-foreground">
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">^</code> <span>Start of string / line</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">$</code> <span>End of string / line</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">\b</code> <span>Word boundary</span></li>
                  </ul>
                </div>

                <div>
                  <h4 className="mb-1 font-medium text-foreground/80">Quantifiers</h4>
                  <ul className="space-y-1 text-muted-foreground">
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">*</code> <span>0 or more</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">+</code> <span>1 or more</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">?</code> <span>0 or 1</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">{`{3}`}</code> <span>Exactly 3</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">{`{3,}`}</code> <span>3 or more</span></li>
                  </ul>
                </div>

                <div>
                  <h4 className="mb-1 font-medium text-foreground/80">Groups & Ranges</h4>
                  <ul className="space-y-1 text-muted-foreground">
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">(a|b)</code> <span>Capture group (a OR b)</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">(?:a)</code> <span>Non-capturing group</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">[abc]</code> <span>Range (a or b or c)</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">[^abc]</code> <span>Not a, b, or c</span></li>
                    <li className="flex justify-between gap-2"><code className="rounded bg-muted px-1 py-0.5 text-xs">[a-z]</code> <span>Range between a to z</span></li>
                  </ul>
                </div>
              </div>
            </details>
          </WorkbenchPanel>
        </div>
      </div>
    </WorkbenchShell>
  );
}
