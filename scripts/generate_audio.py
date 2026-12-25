import math
import random
import struct
import wave
from pathlib import Path

OUT_DIR = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival\public\assets\audio")
SR = 22050


def write_wav(name: str, samples: list[float]):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"{name}.wav"
    peak = max((abs(s) for s in samples), default=1.0)
    scale = 0.88 / max(1.0, peak)
    with wave.open(str(path), "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = int(max(-1.0, min(1.0, s * scale)) * 32767)
            frames.extend(struct.pack("<h", v))
        wf.writeframes(bytes(frames))


def lowpass(samples: list[float], alpha: float) -> list[float]:
    out = []
    y = 0.0
    for x in samples:
        y = y + alpha * (x - y)
        out.append(y)
    return out


def highpass(samples: list[float], alpha: float) -> list[float]:
    out = []
    y = 0.0
    prev_x = 0.0
    for x in samples:
        y = alpha * (y + x - prev_x)
        prev_x = x
        out.append(y)
    return out


def gen_step_snow():
    n = int(SR * 0.14)
    rng = random.Random(101)
    raw = []
    for i in range(n):
        t = i / SR
        # Crunchy winter snow grain envelope
        env = math.sin(min(1.0, t / 0.03) * math.pi * 0.5) * math.exp(-t * 24)
        crunch = (rng.uniform(-1, 1) * 0.75 + math.sin(2 * math.pi * (420 + rng.uniform(-90, 90)) * t) * 0.25)
        raw.append(crunch * env)
    filtered = highpass(lowpass(raw, 0.52), 0.72)
    write_wav("step_snow", [x * 0.55 for x in filtered])


def gen_step_concrete():
    n = int(SR * 0.10)
    rng = random.Random(102)
    raw = []
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 46)
        tap = math.sin(2 * math.pi * (165 - t * 480) * t) * 0.7 + rng.uniform(-1, 1) * 0.45 * math.exp(-t * 70)
        raw.append(tap * env)
    write_wav("step_concrete", lowpass(raw, 0.65))


def gen_jump():
    n = int(SR * 0.16)
    rng = random.Random(103)
    raw = []
    for i in range(n):
        t = i / SR
        env = math.sin(min(1.0, t / 0.025) * math.pi * 0.5) * math.exp(-t * 18)
        freq = 145 + t * 520
        raw.append((math.sin(2 * math.pi * freq * t) * 0.45 + rng.uniform(-1, 1) * 0.3) * env)
    write_wav("jump", lowpass(raw, 0.45))


def gen_land(is_snow: bool):
    n = int(SR * 0.18)
    rng = random.Random(104 if is_snow else 105)
    raw = []
    for i in range(n):
        t = i / SR
        env = math.exp(-t * (22 if is_snow else 34))
        thump = math.sin(2 * math.pi * (95 - t * 240) * t) * 0.85
        grit = rng.uniform(-1, 1) * (0.65 if is_snow else 0.3) * math.exp(-t * 28)
        raw.append((thump + grit) * env)
    write_wav("land_snow" if is_snow else "land_concrete", lowpass(raw, 0.35 if is_snow else 0.48))


def gen_flashlight_click():
    n = int(SR * 0.07)
    rng = random.Random(106)
    raw = []
    for i in range(n):
        t = i / SR
        c1 = math.exp(-t * 140) * (math.sin(2 * math.pi * 2400 * t) + rng.uniform(-0.6, 0.6))
        c2 = math.exp(-max(0.0, t - 0.022) * 160) * (1.0 if t > 0.022 else 0.0) * math.sin(2 * math.pi * 1750 * t)
        raw.append((c1 * 0.6 + c2 * 0.5))
    write_wav("flashlight_click", highpass(raw, 0.78))


def gen_aim_enter():
    n = int(SR * 0.11)
    rng = random.Random(107)
    raw = []
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 55)
        metallic = math.sin(2 * math.pi * 1180 * t) * 0.4 + math.sin(2 * math.pi * 2100 * t) * 0.25 + rng.uniform(-0.25, 0.25)
        raw.append(metallic * env * 0.7)
    write_wav("aim_enter", raw)


def gen_weapon_switch():
    n = int(SR * 0.12)
    rng = random.Random(108)
    raw = []
    for i in range(n):
        t = i / SR
        s1 = math.exp(-t * 48) * (rng.uniform(-0.4, 0.4) + math.sin(2 * math.pi * (480 + t * 1400) * t) * 0.45)
        s2 = (1.0 if t > 0.045 else 0.0) * math.exp(-max(0.0, t - 0.045) * 90) * math.sin(2 * math.pi * 1500 * t) * 0.5
        raw.append(s1 + s2)
    write_wav("weapon_switch", lowpass(raw, 0.58))


def gen_crowbar_pry():
    n = int(SR * 0.36)
    rng = random.Random(109)
    raw = []
    for i in range(n):
        t = i / SR
        # Creak then sharp wooden snap!
        creak = math.sin(2 * math.pi * (210 + 90 * math.sin(t * 28)) * t) * 0.35 * (1.0 if t < 0.22 else 0.0)
        snap = (1.0 if t >= 0.2 else 0.0) * math.exp(-max(0.0, t - 0.2) * 32) * (rng.uniform(-1, 1) * 0.8 + math.sin(2 * math.pi * 640 * t) * 0.5)
        raw.append(creak + snap)
    write_wav("crowbar_pry", lowpass(raw, 0.62))


def gen_door_transition():
    n = int(SR * 0.38)
    rng = random.Random(110)
    raw = []
    for i in range(n):
        t = i / SR
        latch = math.exp(-t * 60) * math.sin(2 * math.pi * 920 * t) * 0.5
        whoosh = math.sin(min(1.0, t / 0.14) * math.pi) * rng.uniform(-0.5, 0.5) * 0.45
        thud = (1.0 if t > 0.22 else 0.0) * math.exp(-max(0.0, t - 0.22) * 26) * math.sin(2 * math.pi * 110 * t) * 0.75
        raw.append(latch + whoosh + thud)
    write_wav("door_transition", lowpass(raw, 0.38))


def gen_stairs_step():
    n = int(SR * 0.34)
    rng = random.Random(111)
    raw = []
    for i in range(n):
        t = i / SR
        s = 0.0
        for onset in (0.0, 0.11, 0.22):
            if t >= onset:
                dt = t - onset
                s += math.exp(-dt * 42) * (math.sin(2 * math.pi * (170 + onset * 140) * dt) * 0.6 + rng.uniform(-0.3, 0.3))
        raw.append(s * 0.75)
    write_wav("stairs_step", lowpass(raw, 0.55))


def gen_safe_unlock():
    n = int(SR * 0.45)
    raw = []
    for i in range(n):
        t = i / SR
        beep1 = (1.0 if t < 0.08 else 0.0) * math.sin(2 * math.pi * 880 * t) * 0.35
        beep2 = (1.0 if 0.09 <= t < 0.18 else 0.0) * math.sin(2 * math.pi * 1320 * t) * 0.4
        clunk = (1.0 if t >= 0.2 else 0.0) * math.exp(-max(0.0, t - 0.2) * 22) * math.sin(2 * math.pi * 135 * t) * 0.85
        raw.append(beep1 + beep2 + clunk)
    write_wav("safe_unlock", raw)


def gen_breach_bang():
    n = int(SR * 0.32)
    rng = random.Random(112)
    raw = []
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 14)
        sub = math.sin(2 * math.pi * (78 - t * 65) * t) * 0.9
        wood = rng.uniform(-0.7, 0.7) * math.exp(-t * 25)
        raw.append((sub + wood) * env)
    write_wav("breach_bang", lowpass(raw, 0.30))


def gen_monster_cues():
    # Zombie low guttural growl
    n = int(SR * 0.42)
    rng = random.Random(113)
    z = []
    for i in range(n):
        t = i / SR
        env = math.sin(min(1.0, t / 0.08) * math.pi * 0.5) * math.exp(-t * 4.5)
        f = 105 + 22 * math.sin(2 * math.pi * 14 * t)
        z.append((math.sin(2 * math.pi * f * t) * 0.5 + math.sin(2 * math.pi * f * 1.5 * t) * 0.3 + rng.uniform(-0.25, 0.25)) * env)
    write_wav("monster_zombie", lowpass(z, 0.25))

    # Hound sharp feral bark/snarl
    n2 = int(SR * 0.26)
    h = []
    for i in range(n2):
        t = i / SR
        env = math.sin(min(1.0, t / 0.03) * math.pi * 0.5) * math.exp(-t * 11)
        f = 340 - t * 520 + 45 * math.sin(2 * math.pi * 38 * t)
        h.append((math.sin(2 * math.pi * max(90, f) * t) * 0.65 + rng.uniform(-0.35, 0.35)) * env)
    write_wav("monster_hound", lowpass(h, 0.45))

    # Raider radio static / metallic pipe clink cue
    n3 = int(SR * 0.24)
    r = []
    for i in range(n3):
        t = i / SR
        env = math.exp(-t * 13)
        r.append((math.sin(2 * math.pi * 620 * t) * 0.4 + math.sin(2 * math.pi * 940 * t) * 0.3 + rng.uniform(-0.3, 0.3)) * env)
    write_wav("monster_raider", lowpass(r, 0.55))


def gen_ui_click():
    n = int(SR * 0.05)
    raw = [math.sin(2 * math.pi * (1450 - (i / SR) * 3500) * (i / SR)) * math.exp(-(i / SR) * 90) * 0.45 for i in range(n)]
    write_wav("ui_click", raw)


if __name__ == "__main__":
    gen_step_snow()
    gen_step_concrete()
    gen_jump()
    gen_land(True)
    gen_land(False)
    gen_flashlight_click()
    gen_aim_enter()
    gen_weapon_switch()
    gen_crowbar_pry()
    gen_door_transition()
    gen_stairs_step()
    gen_safe_unlock()
    gen_breach_bang()
    gen_monster_cues()
    gen_ui_click()
    print("Generated 17 new action & scene SFX WAVs!")
