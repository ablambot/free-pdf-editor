import {
  Layers,
  ShieldCheck,
  Upload,
  Combine,
  CircleHelp,
  PenLine,
  Files,
  Signature,
  Mail,
  MessageSquarePlus,
} from "lucide-react";

const profile = "https://github.com/ablambot";
const email = "lambotarthur19@gmail.com";
const report =
  profile +
  "/free-pdf-editor/issues/new?body=" +
  encodeURIComponent(
    "Please leave out personal details and confidential PDFs. This report is public.\n\n" +
      "### What happened?\n\n### What did you expect?\n\n### Steps to reproduce\n1. \n\n### Device and browser\n",
  );

export function Credit({ details = false }: { details?: boolean }) {
  return (
    <footer className="credit">
      <span>
        Made by{" "}
        <a
          href={profile}
          target="_blank"
          rel="noopener noreferrer"
          title="Ruhtra on GitHub"
        >
          Ruhtra
        </a>
      </span>
      <a href={"mailto:" + email} title={email}>
        <Mail size={15} />
        {details ? email : "Email"}
      </a>
      <a
        href={report}
        target="_blank"
        rel="noopener noreferrer"
        title="Open a public issue on GitHub"
      >
        <MessageSquarePlus size={15} />
        Report an issue
      </a>
    </footer>
  );
}
export function Brand() {
  return (
    <strong className="flex items-center gap-2 text-[23px] tracking-[-1px]">
      <i className="logo">
        <Layers size={24} />
      </i>
      FoldPDF
    </strong>
  );
}
export function Home({
  open,
  help,
}: {
  open: (multi: boolean) => void;
  help: () => void;
}) {
  return (
    <>
      <header>
        <Brand />
        <div className="grow" />
        <span className="privacy">
          <ShieldCheck size={17} />
          100% local & private
        </span>
        <button title="How it works" onClick={help}>
          <CircleHelp size={21} /> Help
        </button>
      </header>
      <main className="landing">
        <section className="drop" onClick={() => open(false)}>
          <svg
            className="hero"
            viewBox="0 0 260 196"
            aria-label="Floating PDF document"
            role="img"
          >
            <defs>
              <linearGradient id="violet" x2=".65" y2="1">
                <stop stopColor="#d2caff" />
                <stop offset="1" stopColor="#7760ec" />
              </linearGradient>
              <linearGradient id="paper" x2=".36" y2="1">
                <stop stopColor="#fff" />
                <stop offset=".58" stopColor="#fafaff" />
                <stop offset="1" stopColor="#e3e6f5" />
              </linearGradient>
              <linearGradient id="fold" x2=".65" y2="1">
                <stop stopColor="white" />
                <stop offset="1" stopColor="#bec5df" />
              </linearGradient>
              <linearGradient id="red" x2=".2" y2="1">
                <stop stopColor="#ff8983" />
                <stop offset=".45" stopColor="#ff5658" />
                <stop offset="1" stopColor="#ec343f" />
              </linearGradient>
              <filter id="blur" x="-60%" width="220%" y="-200%" height="500%">
                <feGaussianBlur stdDeviation="5" />
              </filter>
              <path
                id="sheet"
                d="M93 17H152L185 50V143Q185 157 171 157H93Q79 157 79 143V31Q79 17 93 17Z"
              />
              <path
                id="star"
                d="M0 -14Q2 -2 12 0Q2 2 0 14Q-2 2 -12 0Q-2 -2 0 -14"
                fill="url(#violet)"
              />
            </defs>
            <ellipse
              cx="130"
              cy="181"
              rx="58"
              ry="5"
              fill="#7562cd"
              opacity=".24"
              filter="url(#blur)"
            />
            <g transform="rotate(-14 130 90) translate(-9 1)">
              <rect
                x="79"
                y="24"
                width="103"
                height="134"
                rx="14"
                fill="#715cd9"
              />
              <rect
                x="79"
                y="20"
                width="103"
                height="134"
                rx="14"
                fill="url(#violet)"
                stroke="#ddd6ff"
                strokeWidth="2"
              />
            </g>
            <g transform="rotate(9 130 92)">
              <use href="#sheet" y="5" fill="#a2aaca" />
              <use href="#sheet" y="3" fill="#c4cbe1" />
              <use
                href="#sheet"
                fill="url(#paper)"
                stroke="#fff"
                strokeWidth="2"
              />
              <path
                d="M151 19V42Q151 54 163 54H183"
                fill="#888eb6"
                filter="url(#blur)"
              />
              <path d="M151 16V39Q151 51 163 51H186Z" fill="url(#fold)" />
              <path
                d="M99 60H134M99 76H164M99 92H153"
                stroke="#d1d6e8"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <rect
                x="63"
                y="110"
                width="83"
                height="40"
                rx="11"
                fill="#903c59"
                opacity=".32"
                filter="url(#blur)"
              />
              <rect
                x="62"
                y="107"
                width="83"
                height="40"
                rx="11"
                fill="#ba2537"
              />
              <rect
                x="62"
                y="104"
                width="83"
                height="40"
                rx="11"
                fill="url(#red)"
                stroke="#ff9993"
              />
              <text
                x="103"
                textAnchor="middle"
                y="133"
                fill="white"
                fontWeight="850"
                fontSize="24"
              >
                PDF
              </text>
            </g>
            <use href="#star" transform="translate(39 63)" />
            <use href="#star" transform="translate(214 41) scale(.8)" />
            <use href="#star" transform="translate(202 137) scale(.65)" />
            <circle cx="48" cy="119" r="4" fill="url(#violet)" />
            <circle cx="222" cy="95" r="5" fill="url(#violet)" />
          </svg>
          <h1>Drop your PDF here</h1>
          <p>or choose a file from your device to start editing</p>
          <button className="primary choose">
            <Upload /> Choose PDF
          </button>
          <button
            className="merge"
            onClick={(e) => {
              e.stopPropagation();
              open(true);
            }}
          >
            <Combine size={18} />
            Merge multiple PDFs
          </button>
        </section>
        <div className="features">
          {[PenLine, Signature, Files].map((Icon, i) => (
            <span key={i}>
              <i>
                <Icon size={19} />
              </i>
              {["Edit text & images", "Fill & sign", "Organize pages"][i]}
            </span>
          ))}
        </div>
        <small>
          <ShieldCheck size={16} />
          Your files stay on your device. No uploads.
        </small>
        <Credit />
      </main>
    </>
  );
}
