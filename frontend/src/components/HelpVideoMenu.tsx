import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
// `Youtube` (the brand/logo icon) was REMOVED from lucide-react in the
// installed v1.25.0 (trademark/brand icons were dropped in lucide-react's
// 1.x line) — this import crashed the entire app at load time with
// "does not provide an export named 'Youtube'" (a white screen, no React
// error boundary could catch it since it failed before React even
// mounted). Replaced with the generic `Video` icon, which DOES exist.
import { HelpCircle, PlayCircle, ExternalLink, X, Video, Search } from "lucide-react";
import toast from "react-hot-toast";
import {
  getHelpGroupForPath,
  toYouTubeEmbedUrl,
  YOUTUBE_CHANNEL_URL,
  type HelpVideoItem,
} from "../config/helpVideos";

const TAG_STYLE: Record<string, string> = {
  "How-to": "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  Setup: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  Fix: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  Tips: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  Design: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  Report: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  Safety: "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  Security: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

/**
 * Contextual "?" Help Video button placed in TopNavbar.
 * Automatically shows problem-first YouTube video links for whichever
 * dashboard/page is currently open.
 */
export default function HelpVideoMenu() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeVideo, setActiveVideo] = useState<HelpVideoItem | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const group = useMemo(() => getHelpGroupForPath(pathname), [pathname]);

  const filteredVideos = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return group.videos;
    return group.videos.filter(
      (v) =>
        v.problem.toLowerCase().includes(q) ||
        (v.tag && v.tag.toLowerCase().includes(q))
    );
  }, [group.videos, query]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setActiveVideo(null);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  // Reset search when switching routes
  useEffect(() => {
    setQuery("");
    setOpen(false);
  }, [pathname]);

  const handleSelectVideo = (video: HelpVideoItem) => {
    setOpen(false);
    if (!video.youtubeUrl || !video.youtubeUrl.trim()) {
      toast("Is topic ka video jald YouTube channel par upload hoga", { icon: "🎥" });
      return;
    }
    setActiveVideo(video);
  };

  const embedUrl = activeVideo ? toYouTubeEmbedUrl(activeVideo.youtubeUrl) : null;

  return (
    <>
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Help videos for this dashboard"
          title={`Help videos: ${group.title}`}
          className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-slate-700 dark:hover:text-indigo-300 transition-colors"
        >
          <HelpCircle size={18} />
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[75vh] flex flex-col z-50 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 border-b border-gray-100 dark:border-slate-700 bg-gradient-to-r from-indigo-50 to-white dark:from-slate-800 dark:to-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Video Help Guide
                  </p>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white truncate">
                    {group.title}
                  </h3>
                </div>
                <span className="flex-none text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                  {group.videos.length} videos
                </span>
              </div>

              {group.videos.length >= 4 && (
                <div className="relative mt-2.5">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Kya problem hai? Search karein..."
                    className="w-full pl-7 pr-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
              )}
            </div>

            {/* Problem-based video list */}
            <div className="overflow-y-auto divide-y divide-gray-100 dark:divide-slate-700/70">
              {filteredVideos.length === 0 ? (
                <p className="px-4 py-6 text-xs text-center text-slate-500 dark:text-slate-400">
                  Is search se koi video nahi mila.
                </p>
              ) : (
                filteredVideos.map((video) => {
                  const hasUrl = Boolean(video.youtubeUrl?.trim());
                  return (
                    <button
                      key={video.id}
                      type="button"
                      onClick={() => handleSelectVideo(video)}
                      className="w-full flex items-start gap-3 px-4 py-2.5 text-left hover:bg-indigo-50/70 dark:hover:bg-slate-700/60 transition-colors group"
                    >
                      <PlayCircle
                        size={19}
                        className={`flex-none mt-0.5 transition-transform group-hover:scale-110 ${
                          hasUrl
                            ? "text-red-500 dark:text-red-400"
                            : "text-slate-300 dark:text-slate-500"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium leading-snug text-slate-800 dark:text-slate-100">
                          {video.problem}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          {video.tag && (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                TAG_STYLE[video.tag] ||
                                "bg-gray-100 text-gray-600 dark:bg-slate-700 dark:text-slate-300"
                              }`}
                            >
                              {video.tag}
                            </span>
                          )}
                          {video.duration && (
                            <span className="text-[11px] text-slate-400 dark:text-slate-400">
                              {video.duration}
                            </span>
                          )}
                          {!hasUrl && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                              Coming soon
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer: Full YouTube Channel */}
            <a
              href={YOUTUBE_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center justify-between px-4 py-2.5 border-t border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-900/60 hover:bg-red-50 dark:hover:bg-slate-700 text-xs font-semibold text-red-600 dark:text-red-400 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Video size={16} />
                View All Tutorials on YouTube
              </span>
              <ExternalLink size={13} />
            </a>
          </div>
        )}
      </div>

      {/* Embedded Video Modal */}
      {activeVideo && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-slate-700 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-gray-100 dark:border-slate-700">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {group.title}
                </p>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {activeVideo.problem}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                aria-label="Close video"
                className="flex-none w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="aspect-video w-full bg-black">
              {embedUrl ? (
                <iframe
                  src={embedUrl}
                  title={activeVideo.problem}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
                  <PlayCircle size={40} className="text-red-400" />
                  <p className="text-sm text-slate-200">
                    Yeh link embed nahi ho saka — direct YouTube par kholein.
                  </p>
                  <a
                    href={activeVideo.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                  >
                    Open on YouTube <ExternalLink size={14} />
                  </a>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-5 py-2.5 bg-gray-50 dark:bg-slate-800/70 text-xs">
              <a
                href={activeVideo.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-red-600 dark:text-red-400 hover:underline"
              >
                <Video size={15} /> Open in YouTube <ExternalLink size={12} />
              </a>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="px-3 py-1 rounded-lg font-medium text-slate-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
