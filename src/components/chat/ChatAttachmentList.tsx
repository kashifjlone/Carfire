"use client";

import React from "react";
import { FileText, Download, ExternalLink, X, Loader2 } from "lucide-react";
import {
  formatFileSize,
  isImageAttachment,
  type ChatAttachment,
} from "@/lib/crm/attachments";

interface ChatAttachmentListProps {
  attachments?: ChatAttachment[];
  /** True when rendered inside a dark/colored outbound bubble (white text) */
  inverted?: boolean;
}

export function ChatAttachmentList({
  attachments,
  inverted = false,
}: ChatAttachmentListProps) {
  if (!attachments || attachments.length === 0) return null;

  return (
    <div className="mt-1.5 space-y-1.5">
      {attachments.map((att, idx) => {
        const key = `${att.url}-${idx}`;
        if (isImageAttachment(att)) {
          return (
            <a
              key={key}
              href={att.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${att.name}`}
              className={`block overflow-hidden rounded-xl border transition hover:opacity-95 ${
                inverted
                  ? "border-white/25 bg-black/15"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={att.url}
                alt={att.name}
                loading="lazy"
                className="max-h-44 w-full object-cover"
              />
              <div
                className={`px-2 py-1 text-[10px] flex items-center justify-between gap-2 ${
                  inverted
                    ? "text-white/90 bg-black/20"
                    : "text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-800/80"
                }`}
              >
                <span className="truncate font-medium">{att.name}</span>
                <span className="shrink-0 opacity-80 inline-flex items-center gap-1">
                  {formatFileSize(att.sizeBytes)}
                  <ExternalLink className="w-2.5 h-2.5" />
                </span>
              </div>
            </a>
          );
        }

        return (
          <a
            key={key}
            href={att.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`Download ${att.name}`}
            className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border transition ${
              inverted
                ? "border-white/25 bg-white/15 hover:bg-white/25 text-white"
                : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                inverted
                  ? "bg-white/20 text-white"
                  : "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold truncate leading-tight">{att.name}</div>
              <div
                className={`text-[9.5px] leading-tight mt-0.5 ${
                  inverted ? "text-white/80" : "text-slate-400"
                }`}
              >
                {formatFileSize(att.sizeBytes)}
              </div>
            </div>
            <Download className="w-3.5 h-3.5 shrink-0 opacity-80" />
          </a>
        );
      })}
    </div>
  );
}

interface PendingAttachmentTrayProps {
  attachments: ChatAttachment[];
  uploading: boolean;
  onRemove: (index: number) => void;
}

export function PendingAttachmentTray({
  attachments,
  uploading,
  onRemove,
}: PendingAttachmentTrayProps) {
  if (attachments.length === 0 && !uploading) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {attachments.map((att, idx) => (
        <div
          key={`${att.url}-${idx}`}
          className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10.5px] text-slate-700 dark:text-slate-200 max-w-[200px]"
        >
          {isImageAttachment(att) ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={att.url}
              alt={att.name}
              className="w-5 h-5 rounded object-cover shrink-0"
            />
          ) : (
            <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          )}
          <span className="truncate font-semibold">{att.name}</span>
          <span className="text-[9.5px] text-slate-400 shrink-0">
            {formatFileSize(att.sizeBytes)}
          </span>
          <button
            type="button"
            onClick={() => onRemove(idx)}
            aria-label={`Remove ${att.name}`}
            className="p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 transition shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}

      {uploading && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-[10.5px] font-semibold text-blue-700 dark:text-blue-300">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span>Uploading file...</span>
        </div>
      )}
    </div>
  );
}
