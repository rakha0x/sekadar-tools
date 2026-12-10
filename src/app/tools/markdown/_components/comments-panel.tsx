"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import type { ReviewComment, ReviewThread } from "../_lib/types";
import {
  describeAnchor,
  inferKind,
  toReviewAnchor,
  type AnchoredSelection,
} from "../_lib/comments/anchor";

export interface CommentsPanelProps {
  threads: ReviewThread[];
  onChange: (next: ReviewThread[]) => void;
  onClose: () => void;
  anchorRequest: { selection: AnchoredSelection | null; nonce: number } | null;
  currentName: string;
  liveMode: boolean;
}

export function createThreadId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatTime(timestamp: number): string {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString("en-US");
}

type Filter = "open" | "resolved" | "all";

export function CommentsPanel({
  threads,
  onChange,
  onClose,
  anchorRequest,
  currentName,
  liveMode,
}: CommentsPanelProps) {
  const author = liveMode ? currentName : "Author";
  const [filter, setFilter] = useState<Filter>("open");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [composing, setComposing] = useState<AnchoredSelection | null>(null);
  const [newBody, setNewBody] = useState("");
  const [reply, setReply] = useState<{ threadId: string; parentId: string | null; body: string } | null>(null);
  const [editing, setEditing] = useState<{ threadId: string; commentId: string; body: string } | null>(null);

  const lastNonce = useRef(-1);
  useEffect(() => {
    const nonce = anchorRequest?.nonce ?? -1;
    if (nonce !== lastNonce.current && anchorRequest?.selection) {
      lastNonce.current = nonce;
      setComposing(anchorRequest.selection);
      setNewBody("");
      setFilter("all");
      setActiveId(null);
    }
  }, [anchorRequest]);

  const visible = useMemo(() => {
    if (filter === "open") return threads.filter((thread) => !thread.resolved);
    if (filter === "resolved") return threads.filter((thread) => thread.resolved);
    return threads;
  }, [threads, filter]);

  const openCompose = () => {
    if (!anchorRequest?.selection) return;
    setComposing(anchorRequest.selection);
    setNewBody("");
  };

  const submitNew = () => {
    const body = newBody.trim();
    if (!composing || !body) return;
    const thread: ReviewThread = {
      id: createThreadId(),
      anchor: toReviewAnchor(composing, inferKind(composing)),
      resolved: false,
      createdAt: Date.now(),
      comments: [
        { id: createThreadId(), parentId: null, author, body, createdAt: Date.now() },
      ],
    };
    onChange([...threads, thread]);
    setComposing(null);
    setNewBody("");
    setActiveId(thread.id);
  };

  const submitReply = () => {
    if (!reply) return;
    const body = reply.body.trim();
    if (!body) {
      setReply(null);
      return;
    }
    onChange(
      threads.map((thread) =>
        thread.id === reply.threadId
          ? {
              ...thread,
              comments: [
                ...thread.comments,
                {
                  id: createThreadId(),
                  parentId: reply.parentId,
                  author,
                  body,
                  createdAt: Date.now(),
                },
              ],
            }
          : thread
      )
    );
    setReply(null);
  };

  const commitEdit = () => {
    if (!editing) return;
    const body = editing.body.trim();
    if (!body) {
      setEditing(null);
      return;
    }
    onChange(
      threads.map((thread) =>
        thread.id === editing.threadId
          ? {
              ...thread,
              comments: thread.comments.map((comment) =>
                comment.id === editing.commentId
                  ? { ...comment, body, editedAt: Date.now() }
                  : comment
              ),
            }
          : thread
      )
    );
    setEditing(null);
  };

  const deleteComment = (threadId: string, commentId: string) => {
    onChange(
      threads.map((thread) => {
        if (thread.id !== threadId) return thread;
        const doomed = new Set<string>([commentId]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const comment of thread.comments) {
            if (comment.parentId && doomed.has(comment.parentId) && !doomed.has(comment.id)) {
              doomed.add(comment.id);
              grew = true;
            }
          }
        }
        return { ...thread, comments: thread.comments.filter((c) => !doomed.has(c.id)) };
      })
    );
  };

  const toggleResolve = (threadId: string) => {
    onChange(
      threads.map((thread) =>
        thread.id === threadId ? { ...thread, resolved: !thread.resolved } : thread
      )
    );
  };

  return (
    <aside
      aria-label="Comments"
      className={cn(
        "flex flex-col overflow-hidden border-border/60 bg-card/40",
        "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:max-h-[72dvh] max-md:rounded-t-2xl max-md:shadow-2xl",
        "md:border-l md:rounded-none"
      )}
    >
      <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
        <MessageSquare className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-sm font-medium">Comments</h2>
        <span className="text-xs text-muted-foreground">{threads.length}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            size="xs"
            variant="secondary"
            onClick={openCompose}
            disabled={!anchorRequest?.selection}
          >
            <Plus className="size-3" />
            New
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close comments"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex gap-1 border-b border-border/60 px-3 py-1.5" role="tablist" aria-label="Filter comments">
        {(["open", "resolved", "all"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={cn(
              "rounded px-2 py-0.5 text-xs transition-colors",
              filter === value
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/50"
            )}
          >
            {value === "open" ? "Open" : value === "resolved" ? "Resolved" : "All"}
          </button>
        ))}
      </div>

      {composing ? (
        <div className="space-y-2 border-b border-border/60 bg-muted/30 p-3">
          <div
            className="truncate rounded border border-primary/30 bg-primary/10 px-2 py-1 text-xs text-primary"
            title={describeAnchor(composing)}
          >
            {inferKind(composing) === "media" ? "On media: " : "On: "}
            {describeAnchor(composing)}
          </div>
          <Textarea
            value={newBody}
            onChange={(event) => setNewBody(event.target.value)}
            placeholder="Write a comment…"
            rows={2}
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={submitNew} disabled={!newBody.trim()}>
              Comment
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setComposing(null);
                setNewBody("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {visible.length === 0 ? (
          <p className="px-1 py-3 text-xs text-muted-foreground">
            {threads.length === 0 ? "No comments yet" : `No ${filter} comments`}
          </p>
        ) : (
          visible.map((thread) => (
            <ThreadCard
              key={thread.id}
              thread={thread}
              author={author}
              active={activeId === thread.id}
              onActivate={() => setActiveId(thread.id)}
              onToggleResolve={() => toggleResolve(thread.id)}
              reply={reply}
              onReply={(parentId) => setReply({ threadId: thread.id, parentId, body: "" })}
              onReplyBody={(body) => setReply((prev) => (prev && prev.threadId === thread.id ? { ...prev, body } : prev))}
              onSubmitReply={submitReply}
              onCancelReply={() => setReply(null)}
              editing={editing}
              onStartEdit={(commentId, body) => setEditing({ threadId: thread.id, commentId, body })}
              onEditBody={(commentId, body) => setEditing((prev) => (prev && prev.threadId === thread.id ? { ...prev, commentId, body } : prev))}
              onSubmitEdit={commitEdit}
              onCancelEdit={() => setEditing(null)}
              onDelete={(commentId) => deleteComment(thread.id, commentId)}
            />
          ))
        )}
      </div>
    </aside>
  );
}

interface ThreadCardProps {
  thread: ReviewThread;
  author: string;
  active: boolean;
  onActivate: () => void;
  onToggleResolve: () => void;
  reply: { threadId: string; parentId: string | null; body: string } | null;
  onReply: (parentId: string | null) => void;
  onReplyBody: (body: string) => void;
  onSubmitReply: () => void;
  onCancelReply: () => void;
  editing: { threadId: string; commentId: string; body: string } | null;
  onStartEdit: (commentId: string, body: string) => void;
  onEditBody: (commentId: string, body: string) => void;
  onSubmitEdit: () => void;
  onCancelEdit: () => void;
  onDelete: (commentId: string) => void;
}

function ThreadCard(props: ThreadCardProps) {
  const { thread, author, active } = props;
  const replyForThis = props.reply?.threadId === thread.id ? props.reply : null;

  return (
    <div
      onClick={props.onActivate}
      className={cn(
        "rounded-lg border p-2 transition-colors",
        active ? "border-primary/40 bg-primary/5" : "border-border/60",
        thread.resolved && "opacity-70"
      )}
    >
      <div
        className="truncate text-xs text-muted-foreground"
        title={describeAnchor(thread.anchor)}
      >
        {thread.anchor.kind === "media" ? (
          <span>On {thread.anchor.quote}</span>
        ) : (
          <span>&ldquo;{describeAnchor(thread.anchor)}&rdquo;</span>
        )}
      </div>

      <div className="mt-2 space-y-2">
        {thread.comments
          .filter((comment) => comment.parentId === null)
          .map((comment) => (
            <CommentNode
              key={comment.id}
              {...props}
              thread={thread}
              comment={comment}
              depth={0}
            />
          ))}
      </div>

      {replyForThis ? (
        <div className="mt-2 space-y-1" onClick={(event) => event.stopPropagation()}>
          <Textarea
            value={replyForThis.body}
            onChange={(event) => props.onReplyBody(event.target.value)}
            placeholder={replyForThis.parentId ? "Reply…" : "Add a reply…"}
            rows={2}
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="button" size="xs" onClick={props.onSubmitReply} disabled={!replyForThis.body.trim()}>
              Reply
            </Button>
            <Button type="button" size="xs" variant="ghost" onClick={props.onCancelReply}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            props.onReply(null);
          }}
          className="mt-2 text-xs text-muted-foreground hover:text-foreground"
        >
          + Reply
        </button>
      )}

      <div className="mt-2 flex justify-end">
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={(event) => {
            event.stopPropagation();
            props.onToggleResolve();
          }}
        >
          {thread.resolved ? (
            <>
              <RotateCcw className="size-3" /> Reopen
            </>
          ) : (
            <>
              <Check className="size-3" /> Resolve
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

interface CommentNodeProps extends ThreadCardProps {
  comment: ReviewComment;
  depth: number;
}

function CommentNode({ thread, comment, depth, ...props }: CommentNodeProps) {
  const author = props.author;
  const children = thread.comments.filter((child) => child.parentId === comment.id);
  const own = comment.author === author;
  const isEditing = props.editing?.threadId === thread.id && props.editing.commentId === comment.id;
  const indent = Math.min(depth, 3) * 12;

  return (
    <div style={{ paddingLeft: indent }}>
      {isEditing ? (
        <div onClick={(event) => event.stopPropagation()} className="space-y-1">
          <Textarea
            value={props.editing?.body ?? ""}
            onChange={(event) => props.onEditBody(comment.id, event.target.value)}
            rows={2}
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="button" size="xs" onClick={props.onSubmitEdit} disabled={!props.editing?.body.trim()}>
              Save
            </Button>
            <Button type="button" size="xs" variant="ghost" onClick={props.onCancelEdit}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-sm">{comment.body}</p>
      )}

      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground/80">{comment.author}</span>
        <span>{formatTime(comment.editedAt ?? comment.createdAt)}</span>
        {comment.editedAt ? <span>(edited)</span> : null}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            props.onReply(comment.id);
          }}
          className="hover:text-foreground"
        >
          Reply
        </button>
        {own ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              props.onStartEdit(comment.id, comment.body);
            }}
            className="hover:text-foreground"
          >
            Edit
          </button>
        ) : null}
        {own ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              props.onDelete(comment.id);
            }}
            className="flex items-center gap-0.5 hover:text-destructive"
          >
            <Trash2 className="size-3" />
            Delete
          </button>
        ) : null}
      </div>

      {children.length > 0 ? (
        <div className="mt-2 space-y-2">
          {children.map((child) => (
            <CommentNode
              key={child.id}
              {...props}
              thread={thread}
              comment={child}
              depth={depth + 1}
            />
          ))}
        </div>
      ) : null}

      {children.length === 0 && depth === 0 ? (
        <div />
      ) : null}
    </div>
  );
}

export { Pencil as _Pencil };
