/**
 * 角色行为与九组头发分段物理控制器：负责三级阻尼目光跟随、说话口型包络与姿态动作叠加。
 */
import type { CubismParameterDefinition, CubismPlaybackInstance, MascotGesture } from './types'

interface SpeechCue {
  start: number
  duration: number
  amplitude: number
}

interface SpeechTimeline {
  cues: SpeechCue[]
  duration: number
}

const MOTION_AXES = [
  'ParamAngleX',
  'ParamAngleY',
  'ParamAngleZ',
  'ParamBodyAngleX',
  'ParamBodyAngleY',
  'ParamBodyAngleZ'
] as const

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function smoothstep(value: number): number {
  const x = clamp(value, 0, 1)
  return x * x * (3 - 2 * x)
}

export function buildSpeechTimeline(text: string): SpeechTimeline {
  let cursor = 0.12
  const cues: SpeechCue[] = []
  for (const char of [...text.slice(0, 240)]) {
    if (/\s/.test(char)) {
      cursor += 0.08
      continue
    }
    if (/[，、,:：]/.test(char)) {
      cursor += 0.22
      continue
    }
    if (/[。！？.!?；;]/.test(char)) {
      cursor += 0.42
      continue
    }
    const code = char.codePointAt(0) ?? 65
    const duration = 0.105 + (code % 5) * 0.013
    cues.push({ start: cursor, duration, amplitude: 0.28 + (code % 7) * 0.07 })
    cursor += duration + 0.018
  }
  return { cues, duration: clamp(cursor + 0.35, 1, 24) }
}

function sampleMouthEnvelope(timeline: SpeechTimeline, elapsed: number): number {
  let level = 0
  for (const cue of timeline.cues) {
    const progress = (elapsed - cue.start) / cue.duration
    if (progress >= 0 && progress <= 1) {
      level = Math.max(level, cue.amplitude * Math.sin(Math.PI * progress) ** 1.3)
    }
  }
  return level
}

export class MascotBehaviorController {
  target = { x: 0, y: 0 }
  values: Record<string, number>

  private readonly playback: CubismPlaybackInstance
  private readonly definitions: CubismParameterDefinition[]
  private time = 0
  private gaze = { x: 0, y: 0 }
  private head = { x: 0, y: 0 }
  private body = { x: 0, y: 0 }
  private overlays: Record<string, { value: number; weight: number }> = {}
  private drivers: Record<string, number> = {}
  private offsets: Record<string, number> = Object.fromEntries(MOTION_AXES.map(id => [id, 0]))
  private expression = 0
  private speech: (SpeechTimeline & { start: number; until: number; priority: number }) | null = null
  private activeGesture: { name: MascotGesture; start: number; duration: number } | null = null

  constructor(playback: CubismPlaybackInstance, definitions: CubismParameterDefinition[]) {
    this.playback = playback
    this.definitions = definitions
    this.values = Object.fromEntries(definitions.map(param => [param.id, param.default]))
  }

  get isBusy(): boolean {
    return Boolean(this.speech || this.activeGesture)
  }

  say(text: string, priority = 1): boolean {
    if (this.speech && this.speech.until > this.time && this.speech.priority > priority) {
      return false
    }
    const timeline = buildSpeechTimeline(text)
    this.speech = {
      ...timeline,
      start: this.time,
      until: this.time + timeline.duration,
      priority
    }
    return true
  }

  gesture(name: MascotGesture): void {
    this.activeGesture = {
      name,
      start: this.time,
      duration: name === 'greet' ? 2.4 : 1.6
    }
  }

  stop(): void {
    this.speech = null
    this.activeGesture = null
  }

  step(dt: number, options: { tracking?: boolean; trackingStrength?: number; physicsScale?: number; reducedMotion?: boolean; curious?: boolean } = {}): Record<string, number> {
    const trackingEnabled = options.tracking ?? true
    const trackingStrength = options.trackingStrength ?? 1
    const physicsScale = options.physicsScale ?? 1
    const reduced = options.reducedMotion ?? false
    const curious = options.curious ?? false

    this.time += dt
    const goals: Record<string, number> = {}
    const motionOffsets: Record<string, number> = {}
    let nextExpression = 0

    for (const axis of ['x', 'y'] as const) {
      const rawInput = trackingEnabled && !reduced ? clamp(this.target[axis], -1, 1) : 0
      const curved = Math.tanh(rawInput * 1.35) / Math.tanh(1.35)
      this.gaze[axis] += (curved - this.gaze[axis]) * (1 - Math.exp(-dt * 20))
      this.head[axis] += (curved - this.head[axis]) * (1 - Math.exp(-dt * 5.5))
      this.body[axis] += (this.head[axis] - this.body[axis]) * (1 - Math.exp(-dt * 2.6))
    }

    if (this.speech && this.time >= this.speech.until) {
      this.speech = null
    }
    if (this.speech && !reduced) {
      const elapsed = this.time - this.speech.start
      goals.ParamMouthOpenY = sampleMouthEnvelope(this.speech, elapsed)
      goals.ParamMouthForm = 0.05
      const envelope = smoothstep(elapsed / 0.25) * smoothstep((this.speech.duration - elapsed) / 0.4)
      motionOffsets.ParamAngleX = 2.7 * Math.sin(elapsed * 1.1) * envelope
      motionOffsets.ParamAngleY = 0.8 * Math.sin(elapsed * 2.2) * envelope
      motionOffsets.ParamAngleZ = 0.7 * Math.sin(elapsed * 0.9) * envelope
    }

    if (this.activeGesture) {
      const progress = (this.time - this.activeGesture.start) / this.activeGesture.duration
      if (progress >= 1) {
        this.activeGesture = null
      } else if (!reduced) {
        const envelope = Math.sin(Math.PI * progress) ** 2
        if (this.activeGesture.name === 'nod') {
          motionOffsets.ParamAngleY = (motionOffsets.ParamAngleY || 0) - 8 * Math.sin(progress * Math.PI * 4) * envelope
        } else if (this.activeGesture.name === 'shake') {
          motionOffsets.ParamAngleX = (motionOffsets.ParamAngleX || 0) + 12 * Math.sin(progress * Math.PI * 4) * envelope
        } else if (this.activeGesture.name === 'greet') {
          motionOffsets.ParamAngleZ = (motionOffsets.ParamAngleZ || 0) + 7 * envelope
          motionOffsets.ParamAngleY = (motionOffsets.ParamAngleY || 0) + 2 * envelope
          motionOffsets.ParamBodyAngleZ = -0.55 * envelope
          nextExpression = 0.14 * envelope
        }
      }
    }

    if (curious && !reduced) {
      motionOffsets.ParamAngleZ = (motionOffsets.ParamAngleZ || 0) - 6.5
      motionOffsets.ParamAngleY = (motionOffsets.ParamAngleY || 0) + 3.5
      goals.ParamBrowLY = 0.5
      goals.ParamBrowRY = 0.5
      goals.ParamMouthForm = 0.75
      nextExpression = Math.max(nextExpression, 0.08)
    }

    const trackingOffsets: Record<string, number> = {
      ParamAngleX: this.head.x * 28,
      ParamAngleY: this.head.y * 16,
      ParamAngleZ: -this.head.x * 2.4,
      ParamBodyAngleX: this.body.x * 2.4,
      ParamBodyAngleY: this.body.y * 1.1,
      ParamBodyAngleZ: -this.body.x * 0.8,
      ParamEyeBallX: this.gaze.x * 0.95,
      ParamEyeBallY: this.gaze.y * 0.85
    }

    const base = this.playback.step({ dt, physicsEnabled: false })
    for (const [id, offset] of Object.entries(trackingOffsets)) {
      base[id] = (base[id] ?? 0) + offset * trackingStrength
    }
    for (const id of MOTION_AXES) {
      this.offsets[id] = (this.offsets[id] ?? 0) + ((motionOffsets[id] || 0) - (this.offsets[id] ?? 0)) * (1 - Math.exp(-dt * 9))
      base[id] = (base[id] ?? 0) + (this.offsets[id] ?? 0)
    }
    this.expression += (nextExpression - this.expression) * (1 - Math.exp(-dt * 9))
    for (const eyeId of ['ParamEyeLOpen', 'ParamEyeROpen']) {
      base[eyeId] = (base[eyeId] ?? 1) * (1 - this.expression)
    }
    this.playback.model.apply(base)

    if (reduced) {
      this.speech = null
      this.activeGesture = null
      for (const param of this.definitions) base[param.id] = param.default
      this.gaze = { x: 0, y: 0 }
      this.head = { x: 0, y: 0 }
      this.body = { x: 0, y: 0 }
      this.overlays = {}
      this.expression = 0
      this.playback.model.apply(base)
      this.values = base
      return base
    }

    const overrides: Record<string, number> = {}
    for (const key of new Set([...Object.keys(goals), ...Object.keys(this.overlays)])) {
      const existing = this.overlays[key] ?? { value: base[key] ?? 0, weight: 0 }
      const hasGoal = key in goals
      existing.weight += (Number(hasGoal) - existing.weight) * (1 - Math.exp(-dt * 12))
      existing.value += ((goals[key] ?? base[key] ?? 0) - existing.value) * (1 - Math.exp(-dt * (key === 'ParamMouthOpenY' ? 28 : 12)))
      if (existing.weight < 0.001 && !hasGoal) {
        delete this.overlays[key]
        continue
      }
      this.overlays[key] = existing
      overrides[key] = (base[key] ?? 0) * (1 - existing.weight) + existing.value * existing.weight
    }

    for (const id of MOTION_AXES) {
      const targetVal = overrides[id] ?? base[id] ?? 0
      const prevDriver = this.drivers[id] ?? this.values[id] ?? 0
      overrides[id] = prevDriver + clamp(targetVal - prevDriver, -90 * dt, 90 * dt)
      this.drivers[id] = overrides[id]!
    }

    this.playback.model.apply(overrides)
    this.playback.physics?.evaluate(this.playback.model, dt)
    const evaluated = this.playback.model.values()
    for (const param of this.definitions) {
      let val = evaluated[param.id] ?? param.default
      if (param.id.startsWith('ParamHair')) val *= physicsScale
      evaluated[param.id] = clamp(Number.isFinite(val) ? val : param.default, param.min, param.max)
    }
    this.values = evaluated
    return evaluated
  }
}
