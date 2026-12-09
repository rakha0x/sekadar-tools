"use client";

import { useState, useCallback } from "react";
import {
  Copy,
  Check,
  RefreshCw,
  Globe,
  List,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  useCopy,
  WorkbenchShell,
  WorkbenchToolbar,
  WorkbenchPanel,
  WorkbenchAbout,
} from "@/components/workbench";

// ── UUID generators ────────────────────────────────────────────────

function hexBytes(n: number): string {
  return [...crypto.getRandomValues(new Uint8Array(n))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateV1(): string {
  const now = Date.now();
  const gregorianMs = now + 12219292800000;
  const highMs = Math.floor(gregorianMs / 0x100000000);
  const lowMs = gregorianMs & 0xffffffff;
  const lowTicks = (lowMs * 10000) & 0xffffffff;
  const carry = Math.floor((lowMs * 10000) / 0x100000000);
  const midHiTicks = (highMs * 10000) + carry;

  const low = lowTicks;
  const mid = midHiTicks & 0xffff;
  const hi = (Math.floor(midHiTicks / 0x10000) & 0x0fff) | 0x1000;
  const clockSeq = (parseInt(hexBytes(2), 16) & 0x3fff) | 0x8000;
  const node = hexBytes(6);

  return [
    low.toString(16).padStart(8, "0"),
    mid.toString(16).padStart(4, "0"),
    hi.toString(16).padStart(4, "0"),
    clockSeq.toString(16).padStart(4, "0"),
    node,
  ].join("-");
}

function generateV4(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function generateV7(): string {
  const ms = Date.now();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[0] = Math.floor(ms / 0x10000000000) & 0xff;
  b[1] = Math.floor(ms / 0x100000000) & 0xff;
  b[2] = Math.floor(ms / 0x1000000) & 0xff;
  b[3] = Math.floor(ms / 0x10000) & 0xff;
  b[4] = Math.floor(ms / 0x100) & 0xff;
  b[5] = ms & 0xff;
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function generateNil(): string {
  return "00000000-0000-0000-0000-000000000000";
}

// ── Types & config ────────────────────────────────────────────────

type UUIDVersion = "v1" | "v4" | "v7" | "nil";

interface VersionConfig {
  label: string;
  subtitle: string;
  badge: string;
  description: string;
  fields: { label: string; value: string }[];
  generate: () => string;
}

const versions: Record<UUIDVersion, VersionConfig> = {
  v1: {
    label: "UUID v1",
    subtitle: "Time-based",
    badge: "Version 1",
    description: "UUID v1 encodes the current timestamp (100-nanosecond intervals since Oct 15, 1582) plus a clock sequence and simulated MAC node.",
    fields: [
      { label: "Based on", value: "Timestamp + node" },
      { label: "Uniqueness", value: "Time + randomness" },
      { label: "Sortable", value: "Partial" },
      { label: "Standard", value: "RFC 4122" }
    ],
    generate: generateV1,
  },
  v4: {
    label: "UUID v4",
    subtitle: "Random",
    badge: "Version 4",
    description: "UUID v4 is 122 bits of cryptographically random data. No time or identity info is embedded.",
    fields: [
      { label: "Based on", value: "Random bits" },
      { label: "Uniqueness", value: "Statistical" },
      { label: "Sortable", value: "No" },
      { label: "Standard", value: "RFC 4122" }
    ],
    generate: generateV4,
  },
  v7: {
    label: "UUID v7",
    subtitle: "Unix time",
    badge: "Version 7",
    description: "UUID v7 uses a Unix millisecond timestamp as the most-significant 48 bits, making UUIDs lexicographically sortable.",
    fields: [
      { label: "Based on", value: "Unix ms timestamp" },
      { label: "Uniqueness", value: "Time + 74 random bits" },
      { label: "Sortable", value: "Yes — naturally" },
      { label: "Standard", value: "RFC 9562" }
    ],
    generate: generateV7,
  },
  nil: {
    label: "Nil UUID",
    subtitle: "Empty",
    badge: "Nil / Empty",
    description: "The Nil UUID is a special-case UUID where all 128 bits are zero. Used as a sentinel or null value.",
    fields: [
      { label: "Value", value: "All zeros" },
      { label: "Purpose", value: "Null / sentinel" },
      { label: "Unique?", value: "No" },
      { label: "Standard", value: "RFC 4122" }
    ],
    generate: generateNil,
  },
};

const VERSION_KEYS: UUIDVersion[] = ["v1", "v4", "v7", "nil"];

export default function UUIDGeneratorTool() {
  const [activeVersion, setActiveVersion] = useState<UUIDVersion>("v4");
  const [uuid, setUuid] = useState<string>(() => versions.v4.generate());
  const [bulkCount, setBulkCount] = useState(5);
  const [bulkList, setBulkList] = useState<string[]>([]);
  const [copiedBulkIndex, setCopiedBulkIndex] = useState<number | null>(null);

  const [copied, copy] = useCopy(uuid);
  const [allCopied, copyAll] = useCopy(bulkList.join("\n"));

  const config = versions[activeVersion];

  const handleSelectVersion = useCallback((v: UUIDVersion) => {
    setActiveVersion(v);
    setUuid(versions[v].generate());
    setBulkList([]);
    setCopiedBulkIndex(null);
  }, []);

  const handleRegenerate = useCallback(() => {
    setUuid(versions[activeVersion].generate());
  }, [activeVersion]);

  const handleCopyBulkItem = useCallback(async (val: string, index: number) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedBulkIndex(index);
      setTimeout(() => setCopiedBulkIndex(null), 1500);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = val;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedBulkIndex(index);
      setTimeout(() => setCopiedBulkIndex(null), 1500);
    }
  }, []);

  const handleGenerateBulk = useCallback(() => {
    const list = Array.from({ length: bulkCount }, () =>
      versions[activeVersion].generate()
    );
    setBulkList(list);
    setCopiedBulkIndex(null);
  }, [activeVersion, bulkCount]);

  return (
    <WorkbenchShell
      title="UUID Generator"
      description="Generate universally unique identifiers — v1, v4, v7, and Nil"
      icon={Globe}
      badges={
        <span className="flex items-center gap-1 rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
          <ShieldCheck className="size-3 text-[#c5030c]" />
          100% client-side
        </span>
      }
      toolbar={
        <WorkbenchToolbar
          left={
            <>
              {VERSION_KEYS.map((v) => (
                <button
                  key={v}
                  onClick={() => handleSelectVersion(v)}
                  className={`h-7 rounded-lg border px-2.5 text-xs font-medium transition-colors ${activeVersion === v
                    ? "border-[#c5030c]/30 bg-[#c5030c]/5 text-[#c5030c] dark:border-[#c5030c]/40 dark:bg-[#c5030c]/10"
                    : "border-border/60 bg-card text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                    }`}
                >
                  {versions[v].label}
                  <span className="ml-1 text-[10px] opacity-60">{versions[v].subtitle}</span>
                </button>
              ))}
            </>
          }
          right={
            <button
              type="button"
              onClick={handleRegenerate}
              title="Regenerate UUID"
              aria-label="Regenerate UUID"
              className="flex size-7 items-center justify-center rounded-md border border-border/60 bg-background text-foreground transition-colors hover:bg-muted"
            >
              <RefreshCw className="size-3.5" />
            </button>
          }
        />
      }
    >
      {/* Main Display */}
      <WorkbenchPanel
        title={config.badge}
        meta={config.description}
        actions={
          <button
            type="button"
            onClick={() => void copy()}
            title={copied ? "Copied!" : "Copy UUID"}
            aria-label={copied ? "Copied UUID" : "Copy UUID"}
            className="flex size-7 items-center justify-center rounded-md border border-border/60 bg-background text-foreground transition-colors hover:bg-muted"
          >
            {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
          </button>
        }
      >
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3">
          <span className="flex-1 select-all break-all font-mono text-base font-semibold tracking-wide sm:text-lg">
            {uuid || "—"}
          </span>
        </div>
      </WorkbenchPanel>

      {/* Bulk Generator */}
      <WorkbenchPanel title="Bulk Generate" meta={bulkList.length > 0 ? `${bulkList.length} items` : undefined}>
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="bulk-count" className="text-xs font-medium">Number of UUIDs</Label>
              <Badge variant="secondary" className="h-5 font-mono text-[11px] tabular-nums">
                {bulkCount}
              </Badge>
            </div>
            <input
              id="bulk-count"
              type="range"
              min={1}
              max={20}
              value={bulkCount}
              onChange={(e) => setBulkCount(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#c5030c] [&::-webkit-slider-thumb]:shadow-sm"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
              <span>1</span>
              <span>20</span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateBulk}
              className="h-7 gap-1.5 text-xs"
            >
              <List className="size-3.5" />
              Generate {bulkCount} UUIDs
            </Button>
            {bulkList.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void copyAll()}
                className="h-7 px-2 text-xs font-medium text-[#c5030c] hover:text-[#c5030c]"
              >
                {allCopied ? "✓ Copied!" : "Copy all"}
              </Button>
            )}
          </div>

          {bulkList.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {bulkList.map((id, i) => (
                <li
                  key={i}
                  className="flex items-center gap-2 rounded-lg border border-border/50 bg-muted/30 px-2 py-1 transition-colors hover:bg-muted/50"
                >
                  <span className="flex-1 select-all break-all font-mono text-xs text-muted-foreground">
                    {id}
                  </span>
                  <button
                    onClick={() => void handleCopyBulkItem(id, i)}
                    className="shrink-0 rounded-md p-1 transition-colors hover:bg-muted"
                    title="Copy UUID"
                    aria-label={`Copy UUID ${i + 1}`}
                  >
                    {copiedBulkIndex === i ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="size-3.5 text-muted-foreground hover:text-foreground" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </WorkbenchPanel>

      <WorkbenchAbout
        title={`About ${config.badge}`}
        columns={config.fields.map((f) => [f.label, f.value])}
        badges={["RFC 4122", "RFC 9562", "Web Crypto API", "Client-side Only"]}
      />
    </WorkbenchShell>
  );
}
