import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  ArrowCounterClockwise,
  CaretLeft,
  CaretRight,
  ChartBar,
  Check,
  Compass,
  Cube,
  Info,
  Pause,
  ShareNetwork,
  X,
} from "@phosphor-icons/react"
import type {ExperienceControls} from "~/components/ExperienceShell"
import {useWorldLoadProgress} from "~/components/experiences/WorldLoadProgress"
import {useExperienceI18n} from "~/i18n/experience"
import {useOptionalI18n} from "~/i18n/index"
import {isWorldPaused, subscribeWorldPlayback} from "~/lib/world-playback"
import {ProbabilityStage} from "./components/ProbabilityStage"
import {getShellCopy} from "./copy"
import {LLM_DATA} from "./data"
import {decodeShareState, DEFAULT_SHARE_STATE, encodeShareState} from "./modelMath"
import type {LlmLocale, LlmShareState} from "./types"
import "./styles/LlmInside.css"

const GpuBandwidthScene = lazy(() =>
  import("./components/GpuBandwidthScene").then((m) => ({default: m.GpuBandwidthScene})),
)

const DESKTOP_MEDIA = "(min-width: 768px)"

const SHELL_CSS = `
.li-world.li-shell{box-sizing:border-box;position:relative;inset:auto;width:100%;height:auto;min-height:100svh;overflow-x:clip;overflow-y:visible;background:radial-gradient(ellipse at 50% 0%,#121d2d 0%,#090f18 44%,#060a10 100%);color:#dce6f0;font-family:var(--font-sans,system-ui,-apple-system,sans-serif);font-variant-numeric:tabular-nums;display:flex;flex-direction:column}
.li-shell *,.li-shell *::before,.li-shell *::after{box-sizing:border-box}
.li-shell button,.li-shell a{font:inherit;color:inherit}
.li-shell button:focus-visible,.li-shell a:focus-visible{outline:2px solid #89b4cf;outline-offset:2px}
.li-shell-topbar{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 14px;padding:12px 18px;background:rgba(7,11,17,0.88);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-bottom:1px solid rgba(137,180,207,0.16)}
.li-shell-brand{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 240px}
.li-shell-title-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-width:0}
.li-shell-title{margin:0;font-size:clamp(16px,2.2vw,20px);font-weight:600;letter-spacing:-0.02em;color:#f0f5fa;line-height:1.2}
.li-shell-trace{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:rgba(82,183,136,0.14);border:1px solid rgba(82,183,136,0.42);color:#9de2bf;font-size:11px;font-weight:500;line-height:1.3;max-width:100%}
.li-shell-trace-dot{width:6px;height:6px;border-radius:50%;background:#52b788;flex:0 0 auto;box-shadow:0 0 8px rgba(82,183,136,0.75)}
.li-shell-meta{font-size:11px;color:#8aa0b5;line-height:1.35}
.li-shell-paused{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;background:rgba(229,152,102,0.16);border:1px solid rgba(229,152,102,0.42);color:#f2be98;font-size:11px}
.li-shell-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.li-shell-view-switch{display:inline-flex;align-items:center;padding:2px;border-radius:10px;background:rgba(14,21,32,0.92);border:1px solid rgba(137,180,207,0.2)}
.li-world.li-shell .li-shell-view-btn{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 11px;border:0;border-radius:8px;background:transparent;color:#9eb3c7;font-size:12px;font-weight:500;cursor:pointer;transition:background .16s ease,color .16s ease;white-space:nowrap}
.li-shell-view-btn:hover{color:#eef4fa}
.li-world.li-shell .li-shell-view-btn[aria-pressed="true"]{background:rgba(137,180,207,0.22);color:#f5f9fc;box-shadow:inset 0 0 0 1px rgba(137,180,207,0.38)}
.li-world.li-shell .li-shell-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 11px;border-radius:9px;border:1px solid rgba(137,180,207,0.22);background:rgba(14,21,32,0.86);color:#c7d7e6;font-size:12px;font-weight:500;cursor:pointer;transition:background .16s ease,border-color .16s ease,color .16s ease;white-space:nowrap}
.li-world.li-shell .li-shell-btn:hover{background:rgba(28,42,61,0.92);border-color:rgba(137,180,207,0.45);color:#f2f7fc}
.li-world.li-shell .li-shell-btn[aria-pressed="true"]{background:rgba(137,180,207,0.18);border-color:rgba(137,180,207,0.52);color:#f4f8fc}
.li-shell-btn-icon{min-width:36px;padding:0 9px}
.li-shell-mobile-note{margin:8px 14px 0;padding:8px 12px;border-radius:10px;border:1px solid rgba(137,180,207,0.16);background:rgba(14,21,32,0.68);color:#9bb0c4;font-size:12px;line-height:1.45}
.li-shell-main{flex:1 1 auto;width:100%;min-width:0;max-width:1380px;margin:0 auto;padding:12px 16px 24px}
.li-shell-stage-wrap{width:100%;min-width:0}
.li-shell-gpu-wrap{width:100%;min-width:0;min-height:min(74svh,680px);border-radius:16px;overflow:hidden;border:1px solid rgba(137,180,207,0.18);background:#09101a}
.li-shell-loading{display:flex;align-items:center;justify-content:center;min-height:420px;padding:24px;color:#9eb3c7;font-size:13px}
.li-shell-error{margin:16px 0;padding:22px;border-radius:14px;border:1px solid rgba(217,107,107,0.4);background:rgba(28,16,20,0.72);color:#f2d6d6;display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.li-shell-error h2{margin:0;font-size:16px;color:#ffdede}
.li-shell-error p{margin:0;font-size:13px;line-height:1.55;color:#dfb9b9}
.li-shell-footer{width:100%;max-width:1380px;margin:0 auto;padding:0 16px 22px;font-size:11px;color:#74899e;line-height:1.5;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px}
.li-shell-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:60;display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:999px;background:rgba(14,27,36,0.96);border:1px solid rgba(82,183,136,0.55);color:#bcf0d4;font-size:12px;font-weight:500;box-shadow:0 10px 28px rgba(0,0,0,0.45);max-width:calc(100vw - 24px);text-align:center}
.li-shell-tour{position:fixed;right:18px;bottom:18px;z-index:45;width:min(352px,calc(100vw - 24px));padding:14px 15px;border-radius:14px;background:rgba(11,18,29,0.94);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(137,180,207,0.34);box-shadow:0 18px 46px rgba(0,0,0,0.5);display:flex;flex-direction:column;gap:8px}
.li-shell-tour-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.li-shell-tour-kicker{font-size:11px;letter-spacing:0.04em;color:#89b4cf;font-weight:600}
.li-shell-tour-close{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:7px;background:transparent;color:#9eb3c7;cursor:pointer}
.li-shell-tour-close:hover{background:rgba(137,180,207,0.14);color:#eef4fa}
.li-shell-tour-title{margin:0;font-size:15px;font-weight:600;color:#f1f6fb}
.li-shell-tour-body{margin:0;font-size:12.5px;line-height:1.58;color:#c2d2e2}
.li-shell-tour-note{margin:0;font-size:11.5px;line-height:1.45;color:#e5b288}
.li-shell-tour-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px}
.li-shell-tour-dots{display:flex;align-items:center;gap:6px}
.li-world.li-shell .li-shell-tour-dot{width:8px;height:8px;padding:0;border:0;border-radius:999px;background:rgba(137,180,207,0.28);cursor:pointer;transition:width .18s ease,background .18s ease}
.li-world.li-shell .li-shell-tour-dot[aria-current="step"]{width:20px;background:#89b4cf}
.li-shell-tour-nav{display:flex;align-items:center;gap:6px}
.li-world.li-shell .li-shell-tour-nav button{min-height:32px;padding:0 10px;border-radius:8px;border:1px solid rgba(137,180,207,0.26);background:rgba(20,31,47,0.9);color:#d7e4f0;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.li-shell-tour-nav button:disabled{opacity:0.4;cursor:default}
.li-world.li-shell .li-shell-tour-nav button.is-primary{background:rgba(82,183,136,0.22);border-color:rgba(82,183,136,0.5);color:#ccf5df}
.li-shell-modal-shade{position:fixed;inset:0;z-index:70;background:rgba(4,7,12,0.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px}
.li-shell-modal{position:relative;width:min(600px,100%);max-height:min(86svh,760px);overflow-y:auto;padding:22px 22px 20px;border-radius:16px;background:#0d1520;border:1px solid rgba(137,180,207,0.28);box-shadow:0 24px 64px rgba(0,0,0,0.6);color:#d4e1ed}
.li-shell-modal h2{margin:6px 0 10px;font-size:19px;font-weight:600;color:#f3f8fc}
.li-shell-modal p{margin:8px 0;font-size:13px;line-height:1.65;color:#b8cbdd}
.li-world.li-shell .li-shell-modal-close{position:absolute;top:14px;right:14px;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border:1px solid rgba(137,180,207,0.22);border-radius:9px;background:rgba(14,21,32,0.9);color:#b7c9db;cursor:pointer}
.li-shell-modal-close:hover{color:#fff;border-color:rgba(137,180,207,0.5)}
.li-shell-eyebrow{font-size:11px;letter-spacing:0.08em;color:#89b4cf;font-weight:600}
.li-shell-spec-title{margin:16px 0 8px;font-size:12px;font-weight:600;color:#dce8f3}
.li-shell-specs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0}
.li-shell-spec{padding:9px 10px;border-radius:10px;background:rgba(137,180,207,0.06);border:1px solid rgba(137,180,207,0.14);min-width:0}
.li-shell-spec dt{font-size:11px;color:#869db3;margin:0 0 2px}
.li-shell-spec dd{margin:0;font-size:12.5px;color:#e7eff6;overflow-wrap:anywhere}
.li-shell-links{display:flex;flex-direction:column;gap:7px;margin-top:14px}
.li-shell-links a{font-size:12.5px;color:#9cc7e3;text-decoration:none;border-bottom:1px solid rgba(137,180,207,0.22);padding-bottom:3px;align-self:flex-start}
.li-shell-links a:hover{color:#d0e8f8;border-bottom-color:#9cc7e3}
.li-shell-note{font-size:11.5px;color:#92a8be;line-height:1.55;margin-top:12px}
@media (max-width: 767px){
  .li-shell-topbar{padding:10px 12px;gap:8px}
  .li-shell-actions{width:100%;justify-content:flex-start}
  .li-world.li-shell .li-shell-btn{min-height:36px;padding:0 10px;font-size:12px}
  .li-shell-main{padding:10px 10px 84px}
  .li-shell-footer{padding:0 12px 24px}
  .li-shell-tour{left:12px;right:12px;bottom:12px;width:auto}
  .li-shell-specs{grid-template-columns:1fr}
  .li-shell-trace{font-size:11px;padding:3px 8px}
}
@media (min-width: 768px){
  .li-shell-mobile-note{display:none}
}
`

interface BoundaryProps {
  children: ReactNode
  title: string
  body: string
  retryLabel: string
  resetKey: string
  onFallback?: () => void
  fallbackLabel?: string
}

class ModuleErrorBoundary extends Component<BoundaryProps, {failed: boolean}> {
  state = {failed: false}

  static getDerivedStateFromError() {
    return {failed: true}
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({failed: false})
    }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="li-shell-error" role="alert">
        <h2>{this.props.title}</h2>
        <p>{this.props.body}</p>
        <div style={{display: "flex", flexWrap: "wrap", gap: 8}}>
          <button
            type="button"
            className="li-shell-btn"
            onClick={() => this.setState({failed: false})}
          >
            {this.props.retryLabel}
          </button>
          {this.props.onFallback && this.props.fallbackLabel ? (
            <button type="button" className="li-shell-btn" onClick={this.props.onFallback}>
              {this.props.fallbackLabel}
            </button>
          ) : null}
        </div>
      </div>
    )
  }
}

function readIsDesktop(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true
  return window.matchMedia(DESKTOP_MEDIA).matches
}

function readInitialShareState(desktop: boolean): LlmShareState {
  if (typeof window === "undefined") return {...DEFAULT_SHARE_STATE}
  const raw = new URLSearchParams(window.location.search).get("s")
  const decoded = decodeShareState(raw, DEFAULT_SHARE_STATE)
  const validCal = LLM_DATA.calibration.some((c) => c.id === decoded.calId)
    ? decoded.calId
    : LLM_DATA.calibration[0]?.id ?? DEFAULT_SHARE_STATE.calId
  const validTok = LLM_DATA.tokenization.examples.some((e) => e.id === decoded.tokId)
    ? decoded.tokId
    : LLM_DATA.tokenization.examples[0]?.id ?? DEFAULT_SHARE_STATE.tokId
  const validDev = LLM_DATA.gpuHardware.devices.some((d) => d.id === decoded.gpuDeviceId)
    ? decoded.gpuDeviceId
    : LLM_DATA.gpuHardware.devices[0]?.id ?? DEFAULT_SHARE_STATE.gpuDeviceId
  return {
    ...DEFAULT_SHARE_STATE,
    ...decoded,
    calId: validCal,
    tokId: validTok,
    gpuDeviceId: validDev,
    // Phones (<768px) always boot into pure 2D with zero WebGL overhead.
    view: desktop ? decoded.view : "2d",
  }
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback below
    }
  }
  if (typeof document === "undefined") return false
  try {
    const area = document.createElement("textarea")
    area.value = text
    area.setAttribute("readonly", "true")
    area.style.position = "fixed"
    area.style.opacity = "0"
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function LlmInside({controls}: {controls: ExperienceControls}) {
  const tx = useExperienceI18n()
  const i18n = useOptionalI18n()
  const locale: LlmLocale = i18n?.locale === "en" ? "en" : "zh"
  const copy = useMemo(() => getShellCopy(locale), [locale])
  const progress = useWorldLoadProgress()

  const [isDesktop, setIsDesktop] = useState<boolean>(readIsDesktop)
  const [state, setState] = useState<LlmShareState>(() => readInitialShareState(readIsDesktop()))
  const [worldPaused, setWorldPaused] = useState<boolean>(isWorldPaused)
  const [tourStep, setTourStep] = useState<number>(0)
  const [factsOpen, setFactsOpen] = useState<boolean>(false)
  const [toast, setToast] = useState<string | null>(null)
  const [hasInteracted, setHasInteracted] = useState<boolean>(false)

  const toastTimerRef = useRef<number | null>(null)
  const modalRef = useRef<HTMLElement | null>(null)
  const interactedRef = useRef<boolean>(false)

  // Static JSON bundle is ready synchronously: clear host loading gate immediately.
  useEffect(() => {
    progress.finish()
  }, [progress])

  useEffect(() => {
    return subscribeWorldPlayback({
      onPause: () => setWorldPaused(true),
      onResume: () => setWorldPaused(false),
    })
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
    const mq = window.matchMedia(DESKTOP_MEDIA)
    const onChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches)
      if (!event.matches) {
        setState((prev) => (prev.view === "3d" ? {...prev, view: "2d"} : prev))
      }
    }
    setIsDesktop(mq.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!factsOpen) return
    modalRef.current?.focus()
  }, [factsOpen])

  const markInteracted = useCallback(() => {
    if (!interactedRef.current) {
      interactedRef.current = true
      setHasInteracted(true)
      controls.registerInteraction()
    }
  }, [controls])

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 2400)
  }, [])

  const updateState = useCallback(
    (patch: Partial<LlmShareState>) => {
      markInteracted()
      setState((prev) => {
        const nextView = patch.view
          ? isDesktop
            ? patch.view
            : "2d"
          : prev.view
        return {
          ...prev,
          ...patch,
          view: nextView,
        }
      })
    },
    [isDesktop, markInteracted],
  )

  const handleReset = useCallback(() => {
    markInteracted()
    const fresh: LlmShareState = {
      ...DEFAULT_SHARE_STATE,
      calId: LLM_DATA.calibration[0]?.id ?? DEFAULT_SHARE_STATE.calId,
      tokId: LLM_DATA.tokenization.examples[0]?.id ?? DEFAULT_SHARE_STATE.tokId,
      gpuDeviceId: LLM_DATA.gpuHardware.devices[0]?.id ?? DEFAULT_SHARE_STATE.gpuDeviceId,
      view: "2d",
      tourOpen: false,
    }
    setState(fresh)
    setTourStep(0)
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      url.searchParams.delete("s")
      window.history.replaceState(null, "", url.toString())
    }
  }, [markInteracted])

  const handleShare = useCallback(async () => {
    markInteracted()
    if (typeof window === "undefined") return
    const encoded = encodeShareState(state)
    const url = new URL(window.location.href)
    url.searchParams.set("s", encoded)
    const nextUrl = url.toString()
    window.history.replaceState(null, "", nextUrl)
    const ok = await copyText(nextUrl)
    showToast(ok ? copy.shareCopied : copy.shareUrlOnly)
  }, [copy.shareCopied, copy.shareUrlOnly, markInteracted, showToast, state])

  const applyTourStep = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(copy.tourSteps.length - 1, index))
      const step = copy.tourSteps[clamped]
      setTourStep(clamped)
      if (!step) return
      if (step.tab === "gpu") {
        if (isDesktop) {
          updateState({view: "3d", gpuMode: "decode", tourOpen: true})
        } else {
          updateState({view: "2d", tab: "dot", tourOpen: true})
        }
      } else {
        updateState({view: "2d", tab: step.tab, tourOpen: true})
      }
    },
    [copy.tourSteps, isDesktop, updateState],
  )

  const toggleTour = useCallback(() => {
    markInteracted()
    if (state.tourOpen) {
      setState((prev) => ({...prev, tourOpen: false}))
    } else {
      applyTourStep(tourStep)
    }
  }, [applyTourStep, markInteracted, state.tourOpen, tourStep])

  const hw = LLM_DATA.gpuHardware
  const proof = LLM_DATA.poem.dotProductProof
  const activeStep = copy.tourSteps[tourStep] ?? copy.tourSteps[0]
  const show3D = isDesktop && state.view === "3d"

  return (
    <div
      className="li-world li-shell"
      data-locale={locale}
      data-view={show3D ? "3d" : "2d"}
      data-interacted={hasInteracted ? "true" : "false"}
      data-world-paused={worldPaused ? "true" : "false"}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (factsOpen) {
            e.stopPropagation()
            setFactsOpen(false)
          } else if (state.tourOpen) {
            e.stopPropagation()
            setState((prev) => ({...prev, tourOpen: false}))
          }
        }
      }}
    >
      <style>{SHELL_CSS}</style>

      <header className="li-shell-topbar">
        <div className="li-shell-brand">
          <div className="li-shell-title-row">
            <h1 className="li-shell-title">{tx(copy.title)}</h1>
            <span className="li-shell-trace" data-testid="precomputed-badge">
              <span className="li-shell-trace-dot" aria-hidden="true" />
              {tx(copy.traceBadge)}
            </span>
            {worldPaused ? (
              <span className="li-shell-paused">
                <Pause size={12} weight="fill" aria-hidden="true" />
                {copy.pausedBadge}
              </span>
            ) : null}
          </div>
          <div className="li-shell-meta">{copy.traceMeta}</div>
        </div>

        <div className="li-shell-actions">
          {isDesktop ? (
            <div className="li-shell-view-switch" role="group" aria-label={copy.title}>
              <button
                type="button"
                className="li-shell-view-btn"
                aria-pressed={!show3D}
                onClick={() => updateState({view: "2d"})}
              >
                <ChartBar size={15} aria-hidden="true" />
                {copy.view2D}
              </button>
              <button
                type="button"
                className="li-shell-view-btn"
                aria-pressed={show3D}
                onClick={() => updateState({view: "3d"})}
              >
                <Cube size={15} aria-hidden="true" />
                {copy.view3D}
              </button>
            </div>
          ) : null}

          <button
            type="button"
            className="li-shell-btn"
            aria-pressed={state.tourOpen}
            onClick={toggleTour}
          >
            <Compass size={15} aria-hidden="true" />
            {state.tourOpen ? copy.tourHideLabel : copy.tourLabel}
          </button>

          <button type="button" className="li-shell-btn" onClick={handleShare}>
            {toast ? <Check size={15} aria-hidden="true" /> : <ShareNetwork size={15} aria-hidden="true" />}
            {copy.shareLabel}
          </button>

          <button
            type="button"
            className="li-shell-btn li-shell-btn-icon"
            aria-label={copy.resetLabel}
            title={copy.resetLabel}
            onClick={handleReset}
          >
            <ArrowCounterClockwise size={15} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="li-shell-btn li-shell-btn-icon"
            aria-label={copy.factsLabel}
            title={copy.factsLabel}
            onClick={() => {
              markInteracted()
              setFactsOpen(true)
            }}
          >
            <Info size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      {!isDesktop ? <p className="li-shell-mobile-note">{copy.mobile2DNote}</p> : null}

      <main className="li-shell-main">
        {show3D ? (
          <ModuleErrorBoundary
            title={copy.sceneErrorTitle}
            body={copy.sceneErrorBody}
            retryLabel={copy.retryLabel}
            fallbackLabel={copy.view2D}
            resetKey={`${state.view}-${state.gpuDeviceId}`}
            onFallback={() => updateState({view: "2d"})}
          >
            <div className="li-shell-gpu-wrap">
              <Suspense fallback={<div className="li-shell-loading">{copy.loading3D}</div>}>
                <GpuBandwidthScene
                  hardware={hw}
                  locale={locale}
                  mode={state.gpuMode}
                  deviceId={state.gpuDeviceId}
                  onModeChange={(mode) => updateState({gpuMode: mode})}
                  onDeviceChange={(gpuDeviceId) => updateState({gpuDeviceId})}
                />
              </Suspense>
            </div>
          </ModuleErrorBoundary>
        ) : (
          <ModuleErrorBoundary
            title={copy.stageErrorTitle}
            body={copy.stageErrorBody}
            retryLabel={copy.retryLabel}
            resetKey={state.tab}
          >
            <div className="li-shell-stage-wrap">
              <ProbabilityStage
                data={LLM_DATA}
                locale={locale}
                state={state}
                onStateChange={updateState}
                canShow3D={isDesktop}
                onOpen3D={isDesktop ? () => updateState({view: "3d"}) : undefined}
              />
            </div>
          </ModuleErrorBoundary>
        )}
      </main>

      <footer className="li-shell-footer">
        <span>{copy.footerSource}</span>
        <span>
          {hw.params.toLocaleString("en-US")} params · {hw.bf16MB.toFixed(1)} MB bf16
        </span>
      </footer>

      {state.tourOpen && activeStep ? (
        <aside className="li-shell-tour" aria-label={copy.tourLabel}>
          <div className="li-shell-tour-head">
            <span className="li-shell-tour-kicker">
              {copy.tourStepLabel(tourStep + 1, copy.tourSteps.length)} · {activeStep.kicker}
            </span>
            <button
              type="button"
              className="li-shell-tour-close"
              aria-label={copy.closeLabel}
              onClick={() => updateState({tourOpen: false})}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          <h2 className="li-shell-tour-title">{activeStep.title}</h2>
          <p className="li-shell-tour-body">{activeStep.body}</p>
          {!isDesktop && activeStep.mobileNote ? (
            <p className="li-shell-tour-note">{activeStep.mobileNote}</p>
          ) : null}
          <div className="li-shell-tour-foot">
            <div className="li-shell-tour-dots">
              {copy.tourSteps.map((step, idx) => (
                <button
                  key={step.id}
                  type="button"
                  className="li-shell-tour-dot"
                  aria-label={copy.tourStepLabel(idx + 1, copy.tourSteps.length)}
                  aria-current={idx === tourStep ? "step" : undefined}
                  onClick={() => applyTourStep(idx)}
                />
              ))}
            </div>
            <div className="li-shell-tour-nav">
              <button
                type="button"
                disabled={tourStep === 0}
                onClick={() => applyTourStep(tourStep - 1)}
              >
                <CaretLeft size={13} aria-hidden="true" />
                {copy.tourPrev}
              </button>
              {tourStep < copy.tourSteps.length - 1 ? (
                <button
                  type="button"
                  className="is-primary"
                  onClick={() => applyTourStep(tourStep + 1)}
                >
                  {copy.tourNext}
                  <CaretRight size={13} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="is-primary"
                  onClick={() => updateState({tourOpen: false})}
                >
                  {copy.tourDone}
                </button>
              )}
            </div>
          </div>
        </aside>
      ) : null}

      {factsOpen ? (
        <div className="li-shell-modal-shade" onClick={() => setFactsOpen(false)}>
          <section
            ref={modalRef}
            tabIndex={-1}
            className="li-shell-modal"
            role="dialog"
            aria-modal="true"
            aria-label={copy.factsLabel}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault()
                e.stopPropagation()
                setFactsOpen(false)
                return
              }
              if (e.key !== "Tab") return
              const nodes = modalRef.current?.querySelectorAll<HTMLElement>("button,a[href]")
              if (!nodes?.length) return
              const first = nodes[0]
              const last = nodes[nodes.length - 1]
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault()
                last.focus()
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault()
                first.focus()
              }
            }}
          >
            <button
              type="button"
              className="li-shell-modal-close"
              aria-label={copy.closeLabel}
              onClick={() => setFactsOpen(false)}
            >
              <X size={17} aria-hidden="true" />
            </button>
            <span className="li-shell-eyebrow">{copy.factsEyebrow}</span>
            <h2>{copy.factsTitle}</h2>
            <p>{copy.factsIntro}</p>
            <p>{copy.factsVerify}</p>
            <div className="li-shell-spec-title">{copy.factsSpecHeading}</div>
            <dl className="li-shell-specs">
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.model}</dt>
                <dd>{hw.modelName}</dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.license}</dt>
                <dd>{LLM_DATA.meta.license}</dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.params}</dt>
                <dd>{hw.params.toLocaleString("en-US")}</dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.layers}</dt>
                <dd>
                  {hw.layers} · {hw.numAttentionHeads}Q / {hw.numKeyValueHeads}KV
                </dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.shape}</dt>
                <dd>
                  d={hw.hiddenSize} · FFN={hw.intermediateSize} · V={hw.vocabSize.toLocaleString("en-US")}
                </dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.tied}</dt>
                <dd>
                  [{proof.embedShape[0]}, {proof.embedShape[1]}] ({((hw.embeddingParams / hw.params) * 100).toFixed(1)}%)
                </dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.bf16}</dt>
                <dd>{hw.bf16MB.toFixed(2)} MB</dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.dotCheck}</dt>
                <dd>
                  {proof.maxAbsDlogitFullVocab.toExponential(2)} (fp16 {proof.maxAbsDlogitTop50Fp16.toExponential(2)})
                </dd>
              </div>
              <div className="li-shell-spec">
                <dt>{copy.factsLabels.env}</dt>
                <dd>{LLM_DATA.meta.runEnv}</dd>
              </div>
            </dl>
            <div className="li-shell-links">
              {copy.factsLinks.map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              ))}
            </div>
            <p className="li-shell-note">{copy.factsCaveat}</p>
          </section>
        </div>
      ) : null}

      {toast ? (
        <div className="li-shell-toast" role="status" aria-live="polite">
          <Check size={14} aria-hidden="true" />
          {toast}
        </div>
      ) : null}
    </div>
  )
}
