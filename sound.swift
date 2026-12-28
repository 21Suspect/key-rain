// Key Rain sound: plays a piano on any speaker or headphones of this Mac.
// Hears the piano directly over MIDI (faster than going through the browser). Key Rain talks to it through the
// virtual MIDI port "Key Rain Sound": notes of the song, and these controllers:
//   20 output (0 off, 1 Mac speaker, 2 projector, 3 whatever the Mac's sound menu says, 10+ a device from the list)
//   7 volume, 21 piano, 23 brightness, 24 room, 25 touch, 26 pitch (430 + value / 2 Hz), 19 "send me the list"
// It answers with 20 = output in use, 21 = 1 if the wanted output was not found, 22 = delay in 1/50 s,
// 28 = 1 if the Steinway recordings are missing, and the list of outputs (110 to 116).
import AVFoundation
import CoreAudio
import CoreMIDI

setvbuf(stdout, nil, _IOLBF, 0)
let portName = "Key Rain Sound"
let work = DispatchQueue(label: "audio", qos: .userInteractive)

// ---------- audio devices ----------
func address(_ s: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
  AudioObjectPropertyAddress(mSelector: s, mScope: scope, mElement: 0)
}
func number(_ d: AudioObjectID, _ s: AudioObjectPropertySelector) -> UInt32 {
  var a = address(s), v: UInt32 = 0, n = UInt32(4)
  return AudioObjectGetPropertyData(d, &a, 0, nil, &n, &v) == 0 ? v : 0
}
func deviceName(_ d: AudioObjectID) -> String {
  var a = address(kAudioObjectPropertyName), v: Unmanaged<CFString>?, n = UInt32(8)
  return AudioObjectGetPropertyData(d, &a, 0, nil, &n, &v) == 0 ? (v?.takeRetainedValue() as String? ?? "") : ""
}
func outputs() -> [AudioObjectID] {
  var a = address(kAudioHardwarePropertyDevices), n = UInt32(0)
  let system = AudioObjectID(kAudioObjectSystemObject)
  AudioObjectGetPropertyDataSize(system, &a, 0, nil, &n)
  var ids = [AudioObjectID](repeating: 0, count: Int(n) / 4)
  AudioObjectGetPropertyData(system, &a, 0, nil, &n, &ids)
  return ids.filter { var s = address(kAudioDevicePropertyStreams, kAudioObjectPropertyScopeOutput), z = UInt32(0); return AudioObjectGetPropertyDataSize($0, &s, 0, nil, &z) == 0 && z > 0 }
}
func device(for mode: Int) -> AudioObjectID? {
  let all = outputs()
  if mode == 3 { let d = number(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice); return d == 0 ? nil : d }
  if mode >= 10 { return all.first { slots[deviceName($0)] == mode } }
  let these = all.filter { kind($0) == mode }
  return these.first { number($0, kAudioDevicePropertyTransportType) != kAudioDeviceTransportTypeAirPlay } ?? these.first // a cable beats wireless
}
func kind(_ d: AudioObjectID) -> Int { // 1 Mac speaker, 2 projector, 4 Bluetooth, 5 anything else
  let t = number(d, kAudioDevicePropertyTransportType), n = deviceName(d).lowercased()
  if t == kAudioDeviceTransportTypeBuiltIn { return 1 }
  if t == kAudioDeviceTransportTypeHDMI || t == kAudioDeviceTransportTypeDisplayPort { return 2 } // the projector on a cable
  if t == kAudioDeviceTransportTypeAirPlay && (n.contains("wimius") || n.contains("apple tv")) { return 2 } // the beamer calls itself Apple TV
  return t == kAudioDeviceTransportTypeBluetooth || t == kAudioDeviceTransportTypeBluetoothLE ? 4 : 5
}
var slots: [String: Int] = [:] // every output keeps its number while this program runs

// The Mac's volume keys act on the current system output, which is the beamer while it is connected. So the slider sets
// the built-in speaker's own volume, and the level from before comes back when the speaker is no longer used.
var slider: Float = 0.7, before: (AudioObjectID, Float)?
func hardware(_ d: AudioObjectID) -> Float? {
  var a = address(kAudioDevicePropertyVolumeScalar, kAudioObjectPropertyScopeOutput), v: Float = 0, n = UInt32(4)
  return AudioObjectGetPropertyData(d, &a, 0, nil, &n, &v) == 0 ? v : nil
}
func setHardware(_ d: AudioObjectID, _ to: Float) {
  var a = address(kAudioDevicePropertyVolumeScalar, kAudioObjectPropertyScopeOutput), v = to
  AudioObjectSetPropertyData(d, &a, 0, nil, 4, &v)
}
func giveBack() { if let (d, v) = before { setHardware(d, v); before = nil } }
func applyVolume() {
  if mode == 1, let (d, _) = before {
    setHardware(d, slider * 0.9); engine?.mainMixerNode.outputVolume = 1.4
    print("Mac speaker volume \(Int((hardware(d) ?? 0) * 100)) %")
  } else { engine?.mainMixerNode.outputVolume = pow(slider, 1.6) * 1.4 }
}

// ---------- piano ----------
// Plays the Steinway recordings that come with GarageBand and Logic (4 loudness layers, own recordings for pedal down) straight from memory.
struct Zone { var lo = 0, hi = 0, root = 0, start = 0, end = 0, loopStart = 0, loopEnd = 0, velLo = 0, velHi = 0, pedal = false, pcm = 0, level: Float = 1, tail = 0, tailEnd = 0 }
struct Voice { var on = false, note = 0, held = false, pos = 0.0, rate = 1.0, zone = Zone(), gain: Float = 0, env: Float = 1, fall: Float = 1, attack: Float = 0, age = 0 }

// The characters made from the recordings. layer: which recordings a key press picks (below 1 = softer hammers);
// detune: a second string beside the first, in cents; top: high shelf (Hz, dB); low: low shelf at 180 Hz (dB).
struct Character { var name: String, bank = 0, layer: Float = 1, detune = 0.0, top: (Float, Float) = (3000, 0), low: Float = 0, level: Float = 1, hall = AVAudioUnitReverbPreset.mediumHall }
let characters = [
  Character(name: "Steinway grand"),
  Character(name: "Soft Steinway", layer: 0.45, top: (1500, -11), low: 2),
  Character(name: "Bright Steinway", layer: 1.25, top: (2800, 6), low: -2, level: 0.9),
  Character(name: "Steinway in a concert hall", hall: .largeHall2),
  Character(name: "Honky-tonk", layer: 1.15, detune: 13, top: (2500, 4), low: -4, level: 0.85, hall: .mediumRoom),
  Character(name: "Electric piano", bank: 1, level: 0.6, hall: .plate),
]

final class Piano {
  let banks: [[Zone]], sounds: [UnsafeMutablePointer<Int16>]
  var zones: [Zone] { banks[bank] }
  var bank = 0, layer: Float = 1, detune = 0.0, tune = 1.0, touch: Float = 1, level: Float = 1
  let voices = UnsafeMutablePointer<Voice>.allocate(capacity: 96)
  let ring = UnsafeMutablePointer<(UInt8, UInt8, UInt8)>.allocate(capacity: 1024) // key events: MIDI thread writes, audio thread reads
  let written = UnsafeMutablePointer<Int>.allocate(capacity: 1), taken = UnsafeMutablePointer<Int>.allocate(capacity: 1)
  var pedal = false, clock = 0, rate = 48000.0

  init?() {
    let logic = "/Library/Application Support/Logic/", kind = "/01 Acoustic Pianos/"
    guard let map = FileManager.default.contents(atPath: logic + "Sampler Instruments" + kind + "Steinway Grand Piano 2.exs"),
          let raw = FileManager.default.contents(atPath: logic + "EXS Factory Samples" + kind + "Steinway Piano_consolidated.caf"), raw.count > 4096 else { return nil }
    let count = (raw.count - 4096) / 2, frames = count / 2
    let memory = UnsafeMutablePointer<Int16>.allocate(capacity: count)
    raw.withUnsafeBytes { r in let p = r.baseAddress!.advanced(by: 4096).assumingMemoryBound(to: Int16.self); for i in 0..<count { memory[i] = Int16(bigEndian: p[i]) } }
    let d = [UInt8](map)
    func u32(_ i: Int) -> Int { Int(d[i]) | Int(d[i + 1]) << 8 | Int(d[i + 2]) << 16 | Int(d[i + 3]) << 24 }
    var z: [(Zone, Int)] = [], groups: [(vol: Int, lo: Int, hi: Int, pedal: Bool, keyLo: Int, keyHi: Int)] = [], i = 0
    while i + 84 <= d.count {
      let size = u32(i + 4), type = d[i + 3] & 15, b = i + 84
      if b + size > d.count { break }
      if type == 1 { z.append((Zone(lo: Int(d[b + 6]), hi: Int(d[b + 7]), root: Int(d[b + 1]), start: u32(b + 12), end: 0, loopStart: u32(b + 20), loopEnd: u32(b + 24)), u32(b + 88))) }
      if type == 2 { groups.append((Int(Int8(bitPattern: d[b])), Int(d[b + 5]), Int(d[b + 6]), d[b + 86] == 64, Int(d[b + 88]), Int(d[b + 89]))) }
      i = b + size
    }
    let starts = Set(z.map { $0.0.start }).sorted() + [frames]
    var out: [Zone] = []
    for (zone, g) in z where g < groups.count {
      var q = zone; let grp = groups[g]
      q.end = starts.first { $0 > q.start }!; q.velLo = grp.lo; q.velHi = grp.hi; q.pedal = grp.pedal
      q.lo = max(q.lo, grp.keyLo); q.hi = min(q.hi, grp.keyHi)
      if q.velLo == 0 && !(q.loopStart > q.start + 4410 && q.loopEnd > q.loopStart + 400 && q.loopEnd <= q.end) { q.loopStart = 0; q.loopEnd = 0 }
      if q.lo <= q.hi { out.append(q) }
    }
    // the louder recordings stop after 2-4 s and then carry on, sample for sample, in the softest one
    for k in out.indices where out[k].velLo > 0 {
      if let soft = out.first(where: { $0.velLo == 0 && $0.pedal == out[k].pedal && $0.root == out[k].root }), soft.end - soft.start > out[k].end - out[k].start {
        out[k].tail = soft.start - out[k].start; out[k].tailEnd = soft.end; out[k].loopStart = soft.loopStart; out[k].loopEnd = soft.loopEnd
      }
    }
    // how loud each layer was recorded, so that harder playing always gets louder and never jumps
    for pedal in [false, true] { for v in Set(out.map { $0.velLo }) {
      let these = out.indices.filter { out[$0].velLo == v && out[$0].pedal == pedal }
      if these.isEmpty { continue }
      var sum = 0.0, n = 0.0
      for k in these where out[k].root >= 36 && out[k].root <= 84 { for f in out[k].start..<min(out[k].end, out[k].start + 11025) { let x = Double(memory[f * 2]) / 32768; sum += x * x; n += 1 } }
      let level = Float((sum / max(1, n)).squareRoot()); for k in these { out[k].level = max(0.005, level) }
    } }
    // the electric piano: six recordings, one strength
    var electric: [Zone] = [], more: [UnsafeMutablePointer<Int16>] = [memory]
    let folder = "/Library/Application Support/Logic/Alchemy Samples/Keys/Electric Pianos/EPiano Mrk II/EPiano Mrk II "
    let keys = [("C1", 36), ("F#1", 42), ("C2", 48), ("F#2", 54), ("C3", 60), ("F#3", 66)]
    for (i, (label, root)) in keys.enumerated() {
      guard let f = try? AVAudioFile(forReading: URL(fileURLWithPath: folder + label + ".wav")), f.fileFormat.sampleRate == 44100,
            let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(f.length)), (try? f.read(into: b)) != nil, let d = b.floatChannelData else { continue }
      let n = Int(b.frameLength), m = UnsafeMutablePointer<Int16>.allocate(capacity: n * 2), other = b.format.channelCount > 1 ? 1 : 0
      for k in 0..<n { m[k * 2] = Int16(max(-1, min(1, d[0][k])) * 32767); m[k * 2 + 1] = Int16(max(-1, min(1, d[other][k])) * 32767) }
      var sum = 0.0; for k in 0..<min(n, 11025) { let x = Double(d[0][k]); sum += x * x }
      let level = max(0.005, Float((sum / Double(min(n, 11025))).squareRoot()))
      for pedal in [false, true] { electric.append(Zone(lo: i == 0 ? 0 : keys[i].1 - 3, hi: i == keys.count - 1 ? 127 : keys[i + 1].1 - 4, root: root, end: n, velHi: 127, pedal: pedal, pcm: more.count, level: level)) }
      more.append(m)
    }
    banks = [out, electric.count == 12 ? electric : out]; sounds = more
    voices.initialize(repeating: Voice(), count: 96); ring.initialize(repeating: (0, 0, 0), count: 1024); written.pointee = 0; taken.pointee = 0
  }
  func send(_ a: UInt8, _ b: UInt8, _ c: UInt8) { ring[written.pointee & 1023] = (a, b, c); OSMemoryBarrier(); written.pointee += 1 }
  func reset() { for i in 0..<96 { voices[i].on = false }; pedal = false; taken.pointee = written.pointee }

  private func event(_ e: (UInt8, UInt8, UInt8)) {
    let n = Int(e.1), v = e.0 == 0x90 ? max(1, Int((127 * pow(Float(e.2) / 127, touch)).rounded())) : Int(e.2), release = Float(exp(-1 / (0.11 * rate))), kill = Float(exp(-1 / (0.035 * rate)))
    if e.0 == 0x90 {
      let l = max(1, min(127, Int(Float(v) * layer))); var best = -1
      let set = banks[bank]
      for i in 0..<set.count where set[i].lo <= n && n <= set[i].hi && set[i].velLo <= l && l <= set[i].velHi && set[i].pedal == pedal { best = i }
      if best < 0 { return }
      for i in 0..<96 where voices[i].on && voices[i].note == n { voices[i].fall = kill; voices[i].held = false }
      let z = set[best]
      for cents in detune == 0 ? [0] : [-detune * 0.4, detune * 0.6] {
        var slot = 0
        for i in 0..<96 { if !voices[i].on { slot = i; break }; if voices[i].age < voices[slot].age { slot = i } }
        clock += 1
        voices[slot] = Voice(on: true, note: n, held: true, pos: Double(z.start), rate: pow(2, (Double(n - z.root) + cents / 100) / 12) * 44100 / rate, zone: z,
          gain: (detune == 0 ? 0.085 : 0.06) * level * pow(Float(v) / 100, 1.5) / z.level, env: 1, fall: 1, attack: 0, age: clock)
      }
    } else if e.0 == 0x80 {
      for i in 0..<96 where voices[i].on && voices[i].note == n && voices[i].held { voices[i].held = false; if !pedal && n < 92 { voices[i].fall = release } }
    } else if e.0 == 64 {
      pedal = v >= 64
      if !pedal { for i in 0..<96 where voices[i].on && !voices[i].held && voices[i].note < 92 { voices[i].fall = min(voices[i].fall, release) } }
    }
  }
  func render(_ count: Int, _ left: UnsafeMutablePointer<Float>, _ right: UnsafeMutablePointer<Float>) {
    while taken.pointee < written.pointee { OSMemoryBarrier(); event(ring[taken.pointee & 1023]); taken.pointee += 1 }
    for i in 0..<count { left[i] = 0; right[i] = 0 }
    let fadeIn = Float(1 / (0.0008 * rate)), looping = Float(exp(-1 / (3.0 * rate)))
    for k in 0..<96 where voices[k].on {
      var v = voices[k], z = v.zone
      let pcm = sounds[z.pcm], move = v.rate * tune
      for i in 0..<count {
        if z.tail != 0 && Int(v.pos) + 2 >= z.end { v.pos += Double(z.tail); z.start += z.tail; z.end = z.tailEnd; z.tail = 0; v.zone = z }
        let p = Int(v.pos), t = Float(v.pos - Double(p))
        if p + 2 >= z.end || v.env < 0.00005 { v.on = false; break }
        let q = max(p - 1, z.start), g = v.gain * v.env * v.attack / 32768
        for ch in 0..<2 {
          let a = Float(pcm[q * 2 + ch]), b = Float(pcm[p * 2 + ch]), c = Float(pcm[(p + 1) * 2 + ch]), d = Float(pcm[(p + 2) * 2 + ch])
          let c1 = 0.5 * (c - a), c2 = a - 2.5 * b + 2 * c - 0.5 * d, c3 = 0.5 * (d - a) + 1.5 * (b - c)
          let y = (((c3 * t + c2) * t + c1) * t + b) * g
          if ch == 0 { left[i] += y } else { right[i] += y }
        }
        v.pos += move; v.env *= v.fall; if v.attack < 1 { v.attack = min(1, v.attack + fadeIn) }
        if z.tail == 0 && z.loopEnd > 0 && v.pos >= Double(z.loopEnd) { v.pos -= Double(z.loopEnd - z.loopStart); if v.fall == 1 { v.fall = looping } }
      }
      voices[k] = v
    }
    for i in 0..<count { left[i] = tanhf(left[i]); right[i] = tanhf(right[i]) } // big chords round off instead of crackling
  }
}

var engine: AVAudioEngine?, sampler: AVAudioUnitSampler?, grand: Piano?, mode = 0, wanted = 0, current = AudioObjectID(0)
var room: AVAudioUnitReverb?, tone: AVAudioUnitEQ?
var chosen = 0, bright: Float = 0, wet: Float = 10, touch: Float = 1, pitch = 440.0 // what the page asked for

func applyTone(newPiano: Bool = false) {
  let c = characters[chosen]
  if let g = grand { g.bank = c.bank; g.layer = c.layer; g.detune = c.detune; g.touch = touch; g.level = c.level; g.tune = pitch / (c.bank == 0 ? 442 : 439.7) } // what the recordings themselves are tuned to
  sampler?.globalTuning = Float(1200 * log2(pitch / 440))
  if newPiano { room?.loadFactoryPreset(c.hall) }
  room?.wetDryMix = wet
  if let b = tone?.bands {
    b[0].filterType = .highShelf; b[0].frequency = c.top.0; b[0].gain = c.top.1
    b[1].filterType = .lowShelf; b[1].frequency = 180; b[1].gain = c.low
    b[2].filterType = .highShelf; b[2].frequency = 2500; b[2].gain = bright
    b.forEach { $0.bypass = false }
    tone?.globalGain = -max(0, bright) * 0.4 // room for the extra treble
  }
}
// recordings -> tone -> room -> speaker
func wire(_ e: AVAudioEngine, _ g: Piano?, _ speed: Double) {
  let hall = AVAudioUnitReverb(), eq = AVAudioUnitEQ(numberOfBands: 3), f = AVAudioFormat(standardFormatWithSampleRate: speed, channels: 2)!
  e.attach(hall); e.attach(eq); room = hall; tone = eq
  if let g {
    g.rate = speed
    let source = AVAudioSourceNode(format: f) { _, _, n, list in
      let b = UnsafeMutableAudioBufferListPointer(list)
      g.render(Int(n), b[0].mData!.assumingMemoryBound(to: Float.self), b[1].mData!.assumingMemoryBound(to: Float.self)); return 0
    }
    e.attach(source); e.connect(source, to: eq, format: f)
  } else { let s = AVAudioUnitSampler(); e.attach(s); e.connect(s, to: eq, format: f); print("no Steinway recordings: " + loadBackup(s)); sampler = s }
  e.connect(eq, to: hall, format: f); e.connect(hall, to: e.mainMixerNode, format: f)
  applyTone(newPiano: true)
}
var sounding: [UInt8: UInt64] = [:]

func loadBackup(_ s: AVAudioUnitSampler) -> String {
  let bank = URL(fileURLWithPath: "/System/Library/Components/CoreAudio.component/Contents/Resources/gs_instruments.dls")
  do { try s.loadSoundBankInstrument(at: bank, program: 0, bankMSB: UInt8(kAUSampler_DefaultMelodicBankMSB), bankLSB: 0); s.overallGain = 6; return "the system piano" } catch { return "no piano: \(error)" }
}

func open(_ m: Int) {
  engine?.stop(); engine = nil; sampler = nil; room = nil; tone = nil; current = 0; grand?.reset(); sounding = [:]; mode = 0; giveBack()
  guard m > 0 else { report(missing: false); return }
  guard var dev = device(for: m) else { print("output \(m) not found"); report(missing: true); return }
  if grand == nil { grand = Piano() }
  let e = AVAudioEngine()
  let set = AudioUnitSetProperty(e.outputNode.audioUnit!, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &dev, 4)
  // the smaller the portions, the sooner a key is heard; the default of 512 would add 11 ms
  var frames: UInt32 = 64, a = address(kAudioDevicePropertyBufferFrameSize); AudioObjectSetPropertyData(dev, &a, 0, nil, 4, &frames)
  var speed = e.outputNode.outputFormat(forBus: 0).sampleRate; if speed < 8000 { speed = 48000 }
  wire(e, grand, speed)
  do { try e.start() } catch { print("start failed: \(error)"); report(missing: true); return }
  engine = e; mode = m; current = dev
  if m == 1, let v = hardware(dev) { before = (dev, v) }
  applyVolume()
  print("playing on '\(deviceName(dev))' with \(grand == nil ? "the system piano" : characters[chosen].name), set=\(set), delay \(Int(e.outputNode.presentationLatency * 1000)) ms, portions of \(number(dev, kAudioDevicePropertyBufferFrameSize))")
  report(missing: false)
}

func handle(_ b: [UInt8], fromPage: Bool) {
  guard b.count >= 3 else { return }
  let kind = b[0] & 0xf0
  if fromPage && kind == 0xb0 && b[1] == 20 { wanted = Int(b[2]); if wanted == mode && (wanted == 0 || engine?.isRunning == true && device(for: wanted) == current) { report(missing: false) } else { open(wanted) }; return }
  if fromPage && kind == 0xb0 && b[1] == 7 { slider = Float(b[2]) / 127; applyVolume(); return }
  if fromPage && kind == 0xb0 {
    let x = Float(b[2])
    switch b[1] {
    case 19: sendList(); return
    case 21: let c = min(Int(b[2]), characters.count - 1); if c != chosen { chosen = c; applyTone(newPiano: true) }; return
    case 23: bright = (x - 64) / 64 * 12; applyTone(); return
    case 24: wet = min(100, x); applyTone(); return
    case 25: touch = pow(2, (x - 64) / 64); applyTone(); return // below 1: light, loud comes easily
    case 26: pitch = 430 + Double(b[2]) / 2; applyTone(); return
    default: break
    }
  }
  guard engine != nil else { return }
  if kind == 0x90 && b[2] > 0 {
    let now = DispatchTime.now().uptimeNanoseconds
    if let t = sounding[b[1]], now - t < 8_000_000 { return } // the same key arriving twice from two Fantom zones
    sounding[b[1]] = now
    if let s = sampler { s.startNote(b[1], withVelocity: b[2], onChannel: 0) } else { grand?.send(0x90, b[1], b[2]) }
  } else if kind == 0x80 || kind == 0x90 { if let s = sampler { s.stopNote(b[1], onChannel: 0) } else { grand?.send(0x80, b[1], 0) } }
  else if kind == 0xb0 && b[1] == 64 { if let s = sampler { s.sendController(64, withValue: b[2], onChannel: 0) } else { grand?.send(64, 0, b[2]) } }
}

if CommandLine.arguments.contains("--check") { // silent self-test: work out the sound without playing it
  let began = Date(); guard let g = Piano() else { print("no Steinway"); exit(1) }
  print("loaded \(g.zones.count) recordings in \(Int(Date().timeIntervalSince(began) * 1000)) ms")
  let l = UnsafeMutablePointer<Float>.allocate(capacity: 128), r = UnsafeMutablePointer<Float>.allocate(capacity: 128)
  func play(_ seconds: Double) -> (Float, Float) { // loudest sample, and biggest jump between two samples (a click)
    var top: Float = 0, jump: Float = 0, last: Float? = nil
    for _ in 0..<Int(seconds * 375) { g.render(128, l, r); for i in 0..<128 { top = max(top, abs(l[i])); if let p = last { jump = max(jump, abs(l[i] - p)) }; last = l[i] } }
    return (top, jump)
  }
  for v in [20, 38, 41, 58, 62, 88, 92, 110, 127] { g.send(0x90, 60, UInt8(v)); print("C4 at strength \(v): \(play(0.6).0)"); g.reset() }
  let gaps = (21...108).filter { n in ![20, 50, 75, 110].allSatisfy { v in [false, true].allSatisfy { p in g.zones.contains { $0.lo <= n && n <= $0.hi && $0.velLo <= v && v <= $0.velHi && $0.pedal == p } } } }
  print("keys without sound: \(gaps)")
  for n in [36, 43, 48, 55, 60, 64, 67, 72] { g.send(0x90, UInt8(n), 120) }; print("loud 8-key chord: \(play(1))")
  for n in [36, 43, 48, 55, 60, 64, 67, 72] { g.send(0x80, UInt8(n), 0) }; print("0.3 s after letting go: \(play(0.3).1)", "then", play(1).0, "then", play(0.2).0)
  g.send(64, 0, 127); g.send(0x90, 60, 80); _ = play(0.2); g.send(0x80, 60, 0); _ = play(0.8); print("pedal keeps it ringing: \(play(0.1).0)"); g.send(64, 0, 0); _ = play(1); print("pedal up: \(play(0.1).0)")
  g.send(0x90, 48, 75); print("held 14 s:", (0..<7).map { _ in play(2).0 }); g.reset()
  for n in 30..<110 { g.send(0x90, UInt8(n), 100) }; let t = Date(); _ = play(2); print("80 notes at once use \(Int(Date().timeIntervalSince(t) / 2 * 100)) % of real time")
  exit(0)
}
if let at = CommandLine.arguments.firstIndex(of: "--write"), at + 1 < CommandLine.arguments.count { // silent test of every piano: writes sound files
  grand = Piano()
  for (i, c) in characters.enumerated() { for hz in i == 0 ? [440.0, 432.0] : [440.0] {
    chosen = i; pitch = hz; let e = AVAudioEngine(), f = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 2)!
    try! e.enableManualRenderingMode(.offline, format: f, maximumFrameCount: 512); wire(e, grand, 48000); e.mainMixerNode.outputVolume = 1.4; try! e.start()
    let file = try! AVAudioFile(forWriting: URL(fileURLWithPath: CommandLine.arguments[at + 1] + "/\(i) \(c.name) \(Int(hz)).wav"), settings: f.settings), b = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: 512)!
    func run(_ s: Double) { for _ in 0..<Int(s * 93.75) { _ = try! e.renderOffline(512, to: b); try! file.write(from: b) } }
    grand!.send(0x90, 69, 80); run(2); grand!.send(0x80, 69, 0); run(1)
    for n in [45, 57, 64, 69, 72, 76] { grand!.send(0x90, UInt8(n), 100) }; run(3); for n in [45, 57, 64, 69, 72, 76] { grand!.send(0x80, UInt8(n), 0) }; run(1)
    e.stop(); grand!.reset()
  } }
  exit(0)
}

// ---------- MIDI ----------
var client = MIDIClientRef(), input = MIDIPortRef(), fromPage = MIDIEndpointRef(), toPage = MIDIEndpointRef(), linked = Set<MIDIEndpointRef>()
func name(_ e: MIDIEndpointRef) -> String { var s: Unmanaged<CFString>?; MIDIObjectGetStringProperty(e, kMIDIPropertyDisplayName, &s); return s?.takeRetainedValue() as String? ?? "" }

func messages(_ list: UnsafePointer<MIDIPacketList>) -> [[UInt8]] {
  var out: [[UInt8]] = []
  for p in list.unsafeSequence() {
    let raw = UnsafeRawPointer(p).advanced(by: MemoryLayout<MIDIPacket>.offset(of: \MIDIPacket.data)!)
    let bytes = [UInt8](UnsafeRawBufferPointer(start: raw, count: Int(p.pointee.length)))
    var i = 0
    while i < bytes.count {
      let s = bytes[i]
      guard s >= 0x80 && s < 0xf0 else { i += 1; continue }
      let n = (s & 0xf0 == 0xc0 || s & 0xf0 == 0xd0) ? 2 : 3
      if i + n <= bytes.count { out.append(Array(bytes[i..<(i + n)])) }
      i += n
    }
  }
  return out
}
func report(missing: Bool) {
  let delay = UInt8(min(127, max(0, (engine?.outputNode.presentationLatency ?? 0) * 50)))
  var list = MIDIPacketList(); let p = MIDIPacketListInit(&list)
  let bytes: [UInt8] = [0xb0, 22, delay, 0xb0, 21, missing ? 1 : 0, 0xb0, 20, UInt8(mode)]
  _ = MIDIPacketListAdd(&list, 1024, p, 0, bytes.count, bytes)
  MIDIReceived(toPage, &list)
}
func tell(_ bytes: [UInt8]) {
  let size = bytes.count + 64, raw = UnsafeMutableRawPointer.allocate(byteCount: size, alignment: 8); defer { raw.deallocate() }
  let list = raw.bindMemory(to: MIDIPacketList.self, capacity: 1)
  _ = MIDIPacketListAdd(list, size, MIDIPacketListInit(list), 0, bytes.count, bytes)
  MIDIReceived(toPage, list)
}
func sendList() {
  if grand == nil { grand = Piano() }
  tell([0xb0, 28, grand == nil ? 1 : 0, 0xb0, 110, 0])
  for d in outputs() {
    let n = deviceName(d); if n.isEmpty || n.hasPrefix("CADefaultDeviceAggregate") { continue } // macOS makes these for itself
    if slots[n] == nil { slots[n] = min(127, 10 + slots.count) }
    tell([0xb0, 111, UInt8(slots[n]!), 0xb0, 112, UInt8(kind(d))])
    for x in Array(n.utf8.prefix(90)) { tell([0xb0, 113, x >> 4, 0xb0, 114, x & 15]) }
    tell([0xb0, 115, 0])
  }
  tell([0xb0, 116, 0])
}
func link() {
  let now = (0..<MIDIGetNumberOfSources()).map(MIDIGetSource)
  linked = linked.intersection(now)
  for s in now where !linked.contains(s) {
    let n = name(s).lowercased()
    if n.contains("key rain") || n.contains("daw") || n.contains("ctrl") { continue }
    if MIDIPortConnectSource(input, s, nil) == 0 { linked.insert(s); print("listening to \(name(s))") }
  }
}
if (0..<MIDIGetNumberOfDestinations()).contains(where: { name(MIDIGetDestination($0)).contains(portName) }) { print("Key Rain sound is already running"); exit(0) }
MIDIClientCreateWithBlock("Key Rain Sound" as CFString, &client) { n in
  if n.pointee.messageID == .msgSetupChanged { DispatchQueue.main.async { link() } }
}
MIDIInputPortCreateWithBlock(client, "in" as CFString, &input) { list, _ in let m = messages(list); work.async { m.forEach { handle($0, fromPage: false) } } }
MIDIDestinationCreateWithBlock(client, portName as CFString, &fromPage) { list, _ in let m = messages(list); work.async { m.forEach { handle($0, fromPage: true) } } }
MIDISourceCreate(client, portName as CFString, &toPage)
link()

// the projector came back, or an output changed underneath us: open the wanted one again
var devices = address(kAudioHardwarePropertyDevices)
AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &devices, work) { _, _ in
  sendList()
  if wanted > 0 && (mode != wanted || device(for: wanted) != current) { open(wanted) }
}
// the Mac's sound menu was used
var standard = address(kAudioHardwarePropertyDefaultOutputDevice)
AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &standard, work) { _, _ in
  if wanted == 3 && device(for: 3) != current { open(3) }
}
NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: nil) { n in
  work.asyncAfter(deadline: .now() + 0.3) { if let e = engine, n.object as? AVAudioEngine === e, !e.isRunning, wanted > 0 { open(wanted) } }
}
if CommandLine.arguments.contains("--meter") { // for testing: print the level that is sent to the speaker
  Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { _ in work.async {
    guard let e = engine else { return }
    e.mainMixerNode.removeTap(onBus: 0)
    e.mainMixerNode.installTap(onBus: 0, bufferSize: 2048, format: nil) { b, _ in
      var top: Float = 0; if let d = b.floatChannelData { for i in 0..<Int(b.frameLength) { top = max(top, abs(d[0][i])) } }
      if top > 0.001 { print(String(format: "level %.3f", top)) }
    }
  } }
}
var stops: [DispatchSourceSignal] = []
for sig in [SIGINT, SIGTERM, SIGHUP] {
  signal(sig, SIG_IGN)
  let src = DispatchSource.makeSignalSource(signal: sig, queue: work)
  src.setEventHandler { giveBack(); exit(0) }
  src.resume(); stops.append(src)
}
print("Key Rain sound is ready")
RunLoop.main.run()
