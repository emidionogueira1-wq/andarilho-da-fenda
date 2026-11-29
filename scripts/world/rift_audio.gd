extends Node

# Original procedural ambience and interaction cues; independent music/SFX buses.
var music_player: AudioStreamPlayer
var _clips: Dictionary = {}
var interaction_unlocked := false
var speech_player: AudioStreamPlayer
var _speech_cache: Dictionary = {}
const VOICE_RATE := 11025
const VOWEL_FORMANTS := {
    "a":Vector3(740,1180,2450), "e":Vector3(480,1780,2500),
    "i":Vector3(270,2250,2900), "o":Vector3(510,840,2380),
    "u":Vector3(320,680,2200)
}

func _ready() -> void:
    process_mode = Node.PROCESS_MODE_ALWAYS
    for name_value in ["Music", "SFX"]:
        if AudioServer.get_bus_index(name_value) < 0:
            AudioServer.add_bus()
            AudioServer.set_bus_name(AudioServer.bus_count - 1, name_value)
    music_player = AudioStreamPlayer.new()
    music_player.bus = "Music"
    music_player.volume_db = -19.0
    add_child(music_player)
    speech_player = AudioStreamPlayer.new()
    speech_player.bus = "SFX"
    speech_player.volume_db = -6.0
    add_child(speech_player)
    configure()

func unlock_from_interaction() -> void:
    if interaction_unlocked:
        return
    interaction_unlocked = true
    music_player.stream = _ambience()
    start_music()

func start_music() -> void:
    if interaction_unlocked and not music_player.playing:
        music_player.play()

func configure() -> void:
    var settings: Dictionary = Globals.profile.get("audio", {})
    for pair in [["music", "Music"], ["sfx", "SFX"]]:
        var index := AudioServer.get_bus_index(pair[1])
        AudioServer.set_bus_volume_db(index, linear_to_db(maxf(0.0001, float(settings.get(pair[0], 0.65)))))
    AudioServer.set_bus_mute(AudioServer.get_bus_index("Master"), bool(settings.get("muted", false)))

func _exit_tree() -> void:
    for child in get_children():
        if child is AudioStreamPlayer:
            child.stop()
            child.stream = null
    _clips.clear()
    _speech_cache.clear()

func play_cue(id: String) -> void:
    if not interaction_unlocked:
        return
    start_music()
    if not _clips.has(id):
        _clips[id] = _cue(id)
    var voice := AudioStreamPlayer.new()
    voice.bus = "SFX"
    voice.volume_db = -10.0
    voice.stream = _clips[id]
    add_child(voice)
    voice.finished.connect(voice.queue_free)
    voice.play()

func stop_speech() -> void:
    if is_instance_valid(speech_player):
        speech_player.stop()

func speak(id: String, phonetic_text: String, pitch: float) -> float:
    if not interaction_unlocked:
        return 0.0
    var settings: Dictionary = Globals.profile.get("audio",{})
    var duration := _speech_duration(phonetic_text)
    if bool(settings.get("muted",false)) or float(settings.get("sfx",0.75)) <= 0.001:
        return duration
    var cache_key := id + str(pitch)
    if not _speech_cache.has(cache_key):
        _speech_cache[cache_key] = _synthesize_speech(phonetic_text,pitch)
    speech_player.stop()
    speech_player.stream = _speech_cache[cache_key]
    speech_player.play()
    return speech_player.stream.get_length()

func _phoneme_duration(letter: String) -> float:
    if VOWEL_FORMANTS.has(letter):
        return 0.12
    if letter == ".":
        return 0.14
    if letter == " ":
        return 0.025
    return 0.065

func _speech_duration(text_value: String) -> float:
    var duration := 0.12
    for letter in text_value.to_lower():
        duration += _phoneme_duration(letter)
    return clampf(duration,1.0,2.85)

func _synthesize_speech(text_value: String, base_pitch: float) -> AudioStreamWAV:
    # A glottal source excites three resonators; consonants add brief noise/bursts.
    # This deliberately small synthesizer produces stylized phonetic vocalizations.
    var letters := text_value.to_lower()
    var raw_duration := 0.12
    for letter in letters:
        raw_duration += _phoneme_duration(letter)
    var tempo := _speech_duration(letters) / raw_duration
    var samples := PackedFloat32Array()
    var rng := RandomNumberGenerator.new()
    rng.seed = absi(letters.hash())
    var phase := 0.0
    var elapsed := 0.0
    var peak := 0.001
    for letter in letters:
        var duration := _phoneme_duration(letter) * tempo
        var count := maxi(1,int(duration * VOICE_RATE))
        var formants: Vector3 = VOWEL_FORMANTS.get(letter,Vector3(300,1180,2250))
        var vowel := VOWEL_FORMANTS.has(letter)
        var voiced := vowel or letter in ["m","n","l","r","v","z","b","d","g"]
        var quiet := letter in [" ",".",","]
        var plosive := letter in ["k","t","p","b","d","g"]
        var y1 := Vector3.ZERO
        var y2 := Vector3.ZERO
        var pole := Vector3(exp(-PI * 95.0 / VOICE_RATE),exp(-PI * 130.0 / VOICE_RATE),exp(-PI * 180.0 / VOICE_RATE))
        var coefficient := Vector3(2 * pole.x * cos(TAU * formants.x / VOICE_RATE),2 * pole.y * cos(TAU * formants.y / VOICE_RATE),2 * pole.z * cos(TAU * formants.z / VOICE_RATE))
        var gain := Vector3(1.0-pole.x,1.0-pole.y,1.0-pole.z)
        for i in range(count):
            var progress := float(i) / count
            elapsed += 1.0 / VOICE_RATE
            phase = fmod(phase + base_pitch * (1.0 + 0.018 * sin(elapsed * 31.0)) / VOICE_RATE,1.0)
            var noise := rng.randf_range(-1.0,1.0)
            var pulse := 1.0 if phase < 0.12 else -0.13636
            var excitation := pulse if voiced else noise * 0.55
            if letter in ["s","z","f","v","h"]:
                excitation = excitation * 0.25 + noise * 0.55
            if plosive:
                excitation = noise * 0.8 if progress > 0.65 else 0.0
            var y := coefficient * y1 - pole * pole * y2 + gain * excitation
            y2 = y1
            y1 = y
            var envelope := minf(1.0,minf(progress * 12.0,(1.0-progress) * 10.0))
            var sample := (y.x * 1.0 + y.y * 0.58 + y.z * 0.3) * envelope
            if not vowel:
                sample *= 0.65
            if quiet:
                sample = 0.0
            samples.append(sample)
            peak = maxf(peak,absf(sample))
    samples.resize(samples.size() + int(0.12 * tempo * VOICE_RATE))
    var bytes := PackedByteArray()
    bytes.resize(samples.size() * 2)
    for i in range(samples.size()):
        bytes.encode_s16(i * 2,int(clampf(samples[i] / peak * 0.7,-1.0,1.0) * 32760.0))
    var stream := AudioStreamWAV.new()
    stream.format = AudioStreamWAV.FORMAT_16_BITS
    stream.mix_rate = VOICE_RATE
    stream.data = bytes
    return stream

func set_biome(index: int) -> void:
    music_player.pitch_scale = [1.0, 0.89, 0.75, 0.94][clampi(index, 0, 3)]

func _ambience() -> AudioStreamWAV:
    var rate := 11025
    var seconds := 16.0
    var count := int(rate * seconds)
    var bytes := PackedByteArray()
    bytes.resize(count * 2)
    var frequencies := [110.0, 130.8128, 164.8138, 146.8324]
    for i in range(count):
        var t := float(i) / rate
        var bar := int(t / 4.0) % 4
        var envelope := 0.25 + 0.75 * pow(sin(PI * fmod(t, 4.0) / 4.0), 2.0)
        var f: float = frequencies[bar]
        var sample := sin(TAU * f * t) * 0.25 + sin(TAU * f * 1.5 * t) * 0.12 + sin(TAU * 55.0 * t) * 0.12
        sample *= envelope * minf(1.0, minf(t, seconds - t) * 2.0)
        bytes.encode_s16(i * 2, int(clampf(sample, -1.0, 1.0) * 32760))
    var stream := AudioStreamWAV.new()
    stream.format = AudioStreamWAV.FORMAT_16_BITS
    stream.mix_rate = rate
    stream.data = bytes
    stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
    stream.loop_begin = 0
    stream.loop_end = count
    return stream

func _cue(id: String) -> AudioStreamWAV:
    var duration := 0.25
    var start_frequency := 420.0
    var end_frequency := 680.0
    match id:
        "portal": duration = 0.8; start_frequency = 140.0; end_frequency = 760.0
        "reward": duration = 0.5; start_frequency = 520.0; end_frequency = 1040.0
        "hurt": duration = 0.14; start_frequency = 150.0; end_frequency = 55.0
        "enemy": duration = 0.12; start_frequency = 220.0; end_frequency = 90.0
        "death": duration = 0.85; start_frequency = 260.0; end_frequency = 60.0
        "victory": duration = 1.1; start_frequency = 330.0; end_frequency = 990.0
        "menu": duration = 0.09; start_frequency = 420.0; end_frequency = 520.0
        "slash": duration = 0.13; start_frequency = 760.0; end_frequency = 170.0
        "dash": duration = 0.18; start_frequency = 350.0; end_frequency = 90.0
        "spell": duration = 0.35; start_frequency = 240.0; end_frequency = 880.0
        "parry": duration = 0.23; start_frequency = 920.0; end_frequency = 620.0
        "heal": duration = 0.4; start_frequency = 480.0; end_frequency = 960.0
    var rate := 22050
    var count := int(duration * rate)
    var bytes := PackedByteArray()
    bytes.resize(count * 2)
    var phase := 0.0
    for i in range(count):
        var t := float(i) / count
        phase += TAU * lerpf(start_frequency, end_frequency, t) / rate
        var envelope := sin(PI * t) * (1.0 - t)
        var sample := (sin(phase) * 0.65 + sin(phase * 2.0) * 0.1) * envelope
        bytes.encode_s16(i * 2, int(sample * 24000))
    var stream := AudioStreamWAV.new()
    stream.format = AudioStreamWAV.FORMAT_16_BITS
    stream.mix_rate = rate
    stream.data = bytes
    return stream
