import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  ImagePlus,
  LayoutTemplate,
  Link2,
  ListChecks,
  Shapes,
  StickyNote,
  Table2,
  Type,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

const features = [
  {
    icon: LayoutTemplate,
    title: "Start with the right page",
    description:
      "Create a notebook for a project, class, or idea. Choose from blank, lined, dotted, planner, and other purpose-built page layouts.",
  },
  {
    icon: Shapes,
    title: "Build ideas your way",
    description:
      "Arrange text, sticky notes, shapes, code, equations, tables, lists, and checklists together on a flexible canvas.",
  },
  {
    icon: Link2,
    title: "Keep references close",
    description:
      "Add links with page details and thumbnails, preview supported videos and place uploaded images or files beside your notes.",
  },
  {
    icon: Check,
    title: "Pick up where you left off",
    description:
      "Your notebook pages save as you work. Duplicate a page, undo or redo edits, and switch page layouts as your thinking changes.",
  },
];

const contentTools = [
  { icon: Type, label: "Text" },
  { icon: StickyNote, label: "Sticky notes" },
  { icon: Shapes, label: "Shapes" },
  { icon: ImagePlus, label: "Images & files" },
  { icon: Link2, label: "Links & video" },
  { icon: Table2, label: "Tables" },
  { icon: Code2, label: "Code & equations" },
  { icon: ListChecks, label: "Lists & checklists" },
];

export default function Home() {
  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <Link className="landing-brand" href="/" aria-label="Infolio home">
            <BrandMark />
            <span>infolio</span>
          </Link>
          <nav className="landing-nav" aria-label="Main navigation">
            <a className="landing-nav-section" href="#features">Features</a>
            <a className="landing-nav-section" href="#how-it-works">How it works</a>
            <Link className="landing-sign-in" href="/sign-in">Sign in</Link>
            <Link className="landing-nav-cta" href="/sign-up">
              Get started <ArrowRight aria-hidden="true" size={15} />
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="landing-container landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow"><i /> A workspace for curious minds</span>
            <h1 id="landing-title">Give every idea room to <em>take shape.</em></h1>
            <p>
              Infolio brings your notebooks, notes, and references into one
              flexible space—so it is easier to capture a thought and keep
              building on it.
            </p>
            <div className="landing-hero-actions">
              <Link className="landing-button landing-button-primary" href="/sign-up">
                Create your first notebook <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <a className="landing-button landing-button-secondary" href="#features">
                Explore the features
              </a>
            </div>
            <div className="landing-save-note">
              <Check aria-hidden="true" size={15} />
              Your pages save automatically as you work.
            </div>
          </div>

          <div className="landing-hero-art" aria-hidden="true">
            <div className="landing-art-glow" />
            <div className="landing-app-preview">
              <div className="landing-preview-topbar">
                <span className="landing-preview-brand"><BrandMark /> infolio</span>
                <span className="landing-preview-status"><i /> Saved</span>
              </div>
              <div className="landing-preview-body">
                <aside className="landing-preview-sidebar">
                  <span className="landing-preview-small-label">YOUR NOTEBOOKS</span>
                  <span className="landing-preview-nav-item is-current"><i /> Field notes</span>
                  <span className="landing-preview-nav-item"><i /> Project ideas</span>
                  <span className="landing-preview-nav-item"><i /> Reading list</span>
                  <span className="landing-preview-page-count">3 pages</span>
                </aside>
                <div className="landing-preview-page">
                  <span className="landing-preview-page-label">FIELD NOTES · 01</span>
                  <h2>Ideas are better when they connect.</h2>
                  <span className="landing-preview-rule landing-preview-rule-long" />
                  <span className="landing-preview-rule" />
                  <span className="landing-preview-rule landing-preview-rule-short" />
                  <div className="landing-preview-sticky">
                    <span>THOUGHT TO KEEP</span>
                    <strong>What if these two things belong together?</strong>
                  </div>
                  <div className="landing-preview-link">
                    <span className="landing-preview-link-icon"><Link2 size={15} /></span>
                    <span><b>Reading for later</b><small>Article link · Preview</small></span>
                    <ArrowRight size={14} />
                  </div>
                </div>
              </div>
            </div>
            <div className="landing-art-caption"><BookOpen size={15} /> A little more space to think</div>
          </div>
        </section>

        <section className="landing-tool-strip" aria-label="Notebook content tools">
          <div className="landing-container landing-tool-strip-inner">
            <span className="landing-tool-strip-heading">Make a page your own</span>
            <div className="landing-tool-list">
              {contentTools.map(({ icon: Icon, label }) => (
                <span className="landing-tool-item" key={label}>
                  <Icon aria-hidden="true" size={15} />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-container landing-features" id="features" aria-labelledby="features-title">
          <div className="landing-section-heading">
            <span className="landing-section-kicker">A flexible toolkit</span>
            <h2 id="features-title">From first thought to finished page.</h2>
            <p>
              Keep your material together, then shape each page around the way
              you like to work.
            </p>
          </div>
          <div className="landing-feature-grid">
            {features.map(({ icon: Icon, title, description }, index) => (
              <article className="landing-feature-card" key={title}>
                <span className={`landing-feature-icon landing-feature-icon-${index + 1}`}>
                  <Icon aria-hidden="true" size={19} />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-workflow" id="how-it-works" aria-labelledby="workflow-title">
          <div className="landing-container">
            <div className="landing-section-heading">
              <span className="landing-section-kicker">A simple way to begin</span>
              <h2 id="workflow-title">Make a space. Add what matters. Keep going.</h2>
            </div>
            <ol className="landing-steps">
              <li>
                <span className="landing-step-number">01</span>
                <div><h3>Create a notebook</h3><p>Give a project or interest its own home and choose a cover and starting layout.</p></div>
              </li>
              <li>
                <span className="landing-step-number">02</span>
                <div><h3>Bring your thinking together</h3><p>Add notes, visual elements, files, and useful links to the pages you create.</p></div>
              </li>
              <li>
                <span className="landing-step-number">03</span>
                <div><h3>Return whenever you need</h3><p>Your work is saved to your account, ready for the next idea or edit.</p></div>
              </li>
            </ol>
          </div>
        </section>

        <section className="landing-container landing-final-cta" aria-labelledby="landing-cta-title">
          <div>
            <span className="landing-section-kicker">Ready when you are</span>
            <h2 id="landing-cta-title">Start with one page.</h2>
            <p>Make a notebook for whatever you are figuring out.</p>
          </div>
          <Link className="landing-button landing-button-primary" href="/sign-up">
            Get started with Infolio <ArrowRight aria-hidden="true" size={17} />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <Link className="landing-brand" href="/" aria-label="Infolio home">
            <BrandMark />
            <span>infolio</span>
          </Link>
          <span>Notes, references, and ideas in one place.</span>
        </div>
      </footer>
    </div>
  );
}
