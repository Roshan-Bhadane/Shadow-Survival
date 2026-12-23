#!/usr/bin/env python3
"""Generate crisp anti-aliased RGBA PWA icons for SHADOW SURVIVAL.

Pure Python 3 standard library only (zlib, struct, math, os) — no Pillow/PIL.
Generates:
  - public/assets/icons/icon-192.png (192x192)
  - public/assets/icons/icon-512.png (512x512)
  - public/assets/icons/icon-maskable-512.png (512x512, safe 68% central circle)
  - public/assets/icons/apple-touch-icon.png (180x180)
"""

from __future__ import annotations

import math
import os
import struct
import zlib


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "icons")

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    if v < lo:
        return lo
    if v > hi:
        return hi
    return v


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    outside = math.hypot(max(qx, 0.0), max(qy, 0.0))
    inside = min(max(qx, qy), 0.0)
    return outside + inside - r


def sd_capsule_axis_x(px: float, py: float, x0: float, x1: float, radius: float) -> float:
    cx = clamp(px, x0, x1)
    return math.hypot(px - cx, py) - radius


def sd_capsule_axis_y(px: float, py: float, y0: float, y1: float, radius: float) -> float:
    cy = clamp(py, y0, y1)
    return math.hypot(px, py - cy) - radius


def sd_ellipse_approx(px: float, py: float, rx: float, ry: float) -> float:
    # Fast, well-behaved SDF approximation for ellipses near the boundary.
    nx = px / rx
    ny = py / ry
    k0 = math.hypot(nx, ny)
    if k0 == 0.0:
        return -min(rx, ry)
    k1 = math.hypot(nx / rx, ny / ry)
    return k0 * (k0 - 1.0) / k1


def sd_triangle_iso_up(px: float, py: float, top_y: float, bot_y: float, half_w: float) -> float:
    # Isosceles triangle pointing up centered at x=0, base at bot_y, apex at top_y.
    h = bot_y - top_y
    qx = abs(px)
    qy = py - top_y
    # Edge vector from apex (0,0) to bottom-right (half_w, h)
    ex = half_w
    ey = h
    # Distance to sloped edge
    dot_e = ex * ex + ey * ey
    t = clamp((qx * ex + qy * ey) / dot_e)
    d1 = math.hypot(qx - ex * t, qy - ey * t)
    # Distance to base edge
    tb = clamp(qx / half_w)
    d2 = math.hypot(qx - half_w * tb, qy - h)
    d = min(d1, d2)
    # Sign: inside if below apex, above base, and left of sloped edge
    inside = (qy >= 0.0) and (qy <= h) and (qx * h <= half_w * qy)
    return -d if inside else d


def sd_shield(px: float, py: float, scale_y: float = 1.0) -> float:
    # Smooth, continuous tactical heater shield centered near (0, 0.01)
    ax = abs(px)
    y = py / scale_y
    top_y = -0.34
    mid_y = 0.02
    bot_y = 0.39
    shoulder_w = 0.325
    if y < mid_y:
        # Upper body gently widens slightly toward shoulders and meets mid_y seamlessly
        u = clamp((y - top_y) / (mid_y - top_y))
        half_w = 0.312 + (shoulder_w - 0.312) * math.sin(u * math.pi * 0.5)
        d_side = ax - half_w
        # Subtle upward crest curve in the middle of the top edge
        arch_top = top_y + 0.036 * (ax / shoulder_w) ** 2
        d_top = arch_top - y
        if d_side < 0.0 and d_top < 0.0:
            return max(d_side, d_top)
        return math.hypot(max(d_side, 0.0), max(d_top, 0.0))
    else:
        # Smoothly taper from (shoulder_w, mid_y) down to sharp point (0, bot_y)
        t = clamp((y - mid_y) / (bot_y - mid_y))
        half_w = shoulder_w * (1.0 - t ** 1.65)
        if y <= bot_y and ax <= half_w:
            return -min((half_w - ax) * 0.88, bot_y - y)
        dx = max(ax - half_w, 0.0)
        dy = max(y - bot_y, 0.0)
        return math.hypot(dx, dy) * 0.92


def smin(a: float, b: float, k: float) -> float:
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


def blend(dst_r: float, dst_g: float, dst_b: float,
          src_r: float, src_g: float, src_b: float, alpha: float) -> tuple[float, float, float]:
    a = clamp(alpha)
    inv = 1.0 - a
    return (
        dst_r * inv + src_r * a,
        dst_g * inv + src_g * a,
        dst_b * inv + src_b * a,
    )


def render_icon(size: int, maskable: bool = False) -> bytes:
    """Render RGBA raw PNG scanlines (with filter byte 0 per row)."""
    # Scale entire motif to stay safely inside Android adaptive 68% circle when maskable.
    motif_scale = 0.68 if maskable else 0.90
    inv_scale = 1.0 / motif_scale

    # Anti-aliasing width in normalized motif coordinates
    px_root = 2.0 / float(size)
    aa = px_root * inv_scale * 0.95
    aa_half = aa * 0.5

    # Palette (0..255 float RGB)
    bg_edge = (9.0, 10.0, 13.0)       # #090a0d
    bg_core = (29.0, 18.0, 22.0)      # #1d1216
    grid_col = (54.0, 24.0, 30.0)     # subtle dark crimson tactical ring
    crimson = (201.0, 42.0, 42.0)     # #c92a2a
    crimson_hi = (255.0, 77.0, 77.0)  # #ff4d4d
    crimson_dk = (118.0, 22.0, 26.0)  # deep crimson range ring
    shield_bg = (19.0, 16.0, 20.0)    # obsidian shield fill
    shield_rim = (98.0, 34.0, 40.0)   # subtle metal-crimson rim
    bone_hi = (224.0, 214.0, 200.0)   # top-lit aged bone
    bone_mid = (182.0, 169.0, 154.0)  # dark-bone midtone
    bone_lo = (122.0, 110.0, 100.0)   # shadowed bone
    socket_col = (15.0, 7.0, 9.0)     # hollow dark eye/nose socket
    amber = (240.0, 140.0, 0.0)       # #f08c00
    amber_hi = (255.0, 198.0, 82.0)   # hot center spark

    # Precompute sqrt(0.5) for 45-degree diagonal ticks
    inv_sqrt2 = 0.7071067811865476

    row_stride = 1 + size * 4
    raw = bytearray(row_stride * size)
    pos = 0

    for y in range(size):
        v = ((y + 0.5) / size) * 2.0 - 1.0
        my = v * inv_scale
        raw[pos] = 0  # PNG filter type 0 (None)
        pos += 1

        for x in range(size):
            u = ((x + 0.5) / size) * 2.0 - 1.0
            mx = u * inv_scale

            # 1. Background radial vignette (#090a0d -> #1d1216)
            vr = math.hypot(u, v)
            vig = 1.0 - smoothstep(0.0, 1.18, vr)
            vig_pow = vig * vig * (0.82 + 0.18 * vig)
            r = lerp(bg_edge[0], bg_core[0], vig_pow)
            g = lerp(bg_edge[1], bg_core[1], vig_pow)
            b = lerp(bg_edge[2], bg_core[2], vig_pow)

            # Subtle dark horror vignette warmth directly behind center
            mr = math.hypot(mx, my)
            core_glow = math.exp(-mr * mr * 3.2) * 0.24
            r, g, b = blend(r, g, b, 110.0, 18.0, 24.0, core_glow)

            # Subtle outer edge bezel frame on non-maskable icons
            if not maskable:
                d_frame = abs(sd_rounded_box(u, v, 0.94, 0.94, 0.18)) - 0.009
                a_frame = clamp(0.5 - d_frame / (px_root * 1.1))
                if a_frame > 0.0:
                    r, g, b = blend(r, g, b, 86.0, 24.0, 29.0, a_frame * 0.42)

            # Subtle outer vignette ring omitted on maskable for seamless adaptive cropping

            # 2. Outer ambient crimson reticle glow
            ring_r = 0.66
            d_ring_abs = abs(mr - ring_r)
            glow = math.exp(-d_ring_abs * d_ring_abs * 52.0) * 0.42
            if glow > 0.004:
                r, g, b = blend(r, g, b, crimson[0], crimson[1], crimson[2], glow)

            # 3. Thin outer segmented range ring (broken around cardinals)
            d_outer = abs(mr - 0.785) - 0.011
            if d_outer < aa_half:
                # Gap near cardinal axes
                if min(abs(mx), abs(my)) > 0.135:
                    a = clamp(0.5 - d_outer / aa) * 0.62
                    r, g, b = blend(r, g, b, crimson_dk[0], crimson_dk[1], crimson_dk[2], a)

            # Faint diagonal 45-deg tactical ticks
            rx45 = (mx + my) * inv_sqrt2
            ry45 = (mx - my) * inv_sqrt2
            d_diag_x = sd_capsule_axis_x(abs(rx45), ry45, 0.735, 0.835, 0.009)
            d_diag_y = sd_capsule_axis_y(rx45, abs(ry45), 0.735, 0.835, 0.009)
            d_diag = min(d_diag_x, d_diag_y)
            if d_diag < aa_half:
                a = clamp(0.5 - d_diag / aa) * 0.55
                r, g, b = blend(r, g, b, crimson[0], crimson[1], crimson[2], a)

            # 4. Subtle inner targeting ring
            d_inner_ring = abs(mr - 0.455) - 0.0085
            if d_inner_ring < aa_half:
                a = clamp(0.5 - d_inner_ring / aa) * 0.52
                r, g, b = blend(r, g, b, crimson[0], crimson[1], crimson[2], a)

            # 5. Dark tactical shield silhouette behind skull
            d_shield = sd_shield(mx, my - 0.015, scale_y=1.0)
            if d_shield < 0.03:
                # Soft drop shadow under shield
                a_sh = math.exp(-max(d_shield, 0.0) * 38.0) * 0.48
                if d_shield > 0.0:
                    r, g, b = blend(r, g, b, 0.0, 0.0, 0.0, a_sh)
                if d_shield < aa_half:
                    a = clamp(0.5 - d_shield / aa)
                    # Slight vertical shading across shield plate
                    sh_t = clamp((my + 0.35) / 0.74)
                    sr = lerp(34.0, shield_bg[0], sh_t)
                    sg = lerp(24.0, shield_bg[1], sh_t)
                    sb = lerp(28.0, shield_bg[2], sh_t)
                    r, g, b = blend(r, g, b, sr, sg, sb, a * 0.94)
                    # Rim highlight
                    d_rim = abs(d_shield + 0.012) - 0.011
                    if d_rim < aa_half:
                        ar = clamp(0.5 - d_rim / aa)
                        r, g, b = blend(r, g, b, shield_rim[0], shield_rim[1], shield_rim[2], ar * 0.85)

            # 6. Stylized dark-bone skull motif centered slightly low so forehead/brow reads fiercely
            d_cranium = sd_ellipse_approx(mx, my + 0.068, 0.225, 0.212)
            d_jaw = sd_rounded_box(mx, my - 0.145, 0.126, 0.095, 0.036)
            d_cheek_l = sd_ellipse_approx(mx + 0.142, my - 0.056, 0.072, 0.058)
            d_cheek_r = sd_ellipse_approx(mx - 0.142, my - 0.056, 0.072, 0.058)
            d_skull = smin(d_cranium, d_jaw, 0.058)
            d_skull = smin(d_skull, min(d_cheek_l, d_cheek_r), 0.030)

            if d_skull < aa_half + 0.025:
                # Subtle dark outline around skull for crisp readability
                d_out = d_skull - 0.015
                if d_out < aa_half:
                    ao = clamp(0.5 - d_out / aa)
                    r, g, b = blend(r, g, b, 18.0, 8.0, 11.0, ao * 0.84)

                if d_skull < aa_half:
                    a_sk = clamp(0.5 - d_skull / aa)
                    # Sculpted top-lit dark-bone shading with subtle side falloff
                    y_shade = clamp((my + 0.28) / 0.52)
                    x_shade = clamp(abs(mx) / 0.24)
                    br = lerp(bone_hi[0], bone_lo[0], y_shade * 0.68 + x_shade * 0.34)
                    bg = lerp(bone_hi[1], bone_lo[1], y_shade * 0.68 + x_shade * 0.34)
                    bb = lerp(bone_hi[2], bone_lo[2], y_shade * 0.68 + x_shade * 0.34)
                    # Soft brow shadow band across eye line
                    brow_shadow = math.exp(-((my + 0.018) / 0.068) ** 2) * 0.22
                    br *= 1.0 - brow_shadow
                    bg *= 1.0 - brow_shadow
                    bb *= 1.0 - brow_shadow
                    # Subtle inner edge bevel shadow
                    bevel = clamp(-d_skull / 0.036)
                    br = lerp(bone_mid[0] * 0.60, br, bevel)
                    bg = lerp(bone_mid[1] * 0.56, bg, bevel)
                    bb = lerp(bone_mid[2] * 0.54, bb, bevel)
                    r, g, b = blend(r, g, b, br, bg, bb, a_sk)

                    # Menacing angled hollow eye sockets (mirrored: inner corner lower -> fierce brow)
                    ex_off = abs(mx) - 0.098
                    ey_off = my + 0.010
                    rx_e = ex_off * 0.94 - ey_off * 0.34
                    ry_e = ex_off * 0.34 + ey_off * 0.94
                    d_eye = sd_ellipse_approx(rx_e, ry_e, 0.062, 0.049)
                    # Clip top edge slanted downward toward center bridge (angry V-brow)
                    d_brow_cut = -((ey_off + 0.030) + ex_off * 0.42)
                    d_eye = max(d_eye, d_brow_cut)
                    if d_eye < aa_half:
                        ae = clamp(0.5 - d_eye / aa)
                        r, g, b = blend(r, g, b, socket_col[0], socket_col[1], socket_col[2], ae)
                        # Sharp crimson ember deep inside socket
                        d_ember = math.hypot(abs(mx) - 0.098, my + 0.004)
                        ember_glow = math.exp(-d_ember * d_ember * 1200.0) * 0.80
                        r, g, b = blend(r, g, b, crimson_hi[0], crimson_hi[1], crimson_hi[2], ember_glow * ae)
                        d_pupil = d_ember - 0.013
                        if d_pupil < aa_half:
                            ap = clamp(0.5 - d_pupil / aa) * ae
                            r, g, b = blend(r, g, b, crimson_hi[0], crimson_hi[1], crimson_hi[2], ap)

                    # Nasal cavity (narrow dark tactical triangle)
                    d_nose = sd_triangle_iso_up(mx, my, 0.056, 0.132, 0.032)
                    if d_nose < aa_half:
                        an = clamp(0.5 - d_nose / aa)
                        r, g, b = blend(r, g, b, socket_col[0], socket_col[1], socket_col[2], an)

                    # Jaw teeth divider slits
                    if 0.165 <= my <= 0.248:
                        d_t0 = sd_capsule_axis_y(mx, my, 0.172, 0.246, 0.010)
                        d_t1 = sd_capsule_axis_y(abs(mx) - 0.046, my, 0.176, 0.246, 0.009)
                        d_t2 = sd_capsule_axis_y(abs(mx) - 0.090, my, 0.182, 0.242, 0.008)
                        d_teeth = min(d_t0, min(d_t1, d_t2))
                        if d_teeth < aa_half:
                            at = clamp(0.5 - d_teeth / aa)
                            r, g, b = blend(r, g, b, socket_col[0], socket_col[1], socket_col[2], at)

            # 7. Primary glowing crimson tactical reticle ring (#c92a2a -> #ff4d4d)
            d_ring = d_ring_abs - 0.025
            if d_ring < aa_half:
                a = clamp(0.5 - d_ring / aa)
                # Bright hot core along the center line of the ring
                core = 1.0 - clamp(d_ring_abs / 0.025)
                cr = lerp(crimson[0], crimson_hi[0], core * 0.72)
                cg = lerp(crimson[1], crimson_hi[1], core * 0.65)
                cb = lerp(crimson[2], crimson_hi[2], core * 0.62)
                r, g, b = blend(r, g, b, cr, cg, cb, a)

            # 8. Four crisp crosshair ticks (N, S, E, W)
            d_tick_h = sd_capsule_axis_x(abs(mx), my, 0.495, 0.875, 0.022)
            d_tick_v = sd_capsule_axis_y(mx, abs(my), 0.495, 0.875, 0.022)
            d_tick = min(d_tick_h, d_tick_v)
            if d_tick < 0.055:
                # Tight crimson bloom around crosshair ticks
                tg = math.exp(-max(d_tick, 0.0) * max(d_tick, 0.0) * 1400.0) * 0.45
                r, g, b = blend(r, g, b, crimson_hi[0], crimson[1], crimson[2], tg)
                if d_tick < aa_half:
                    a = clamp(0.5 - d_tick / aa)
                    # Crisp bright center ridge along tick
                    ridge = clamp(-d_tick / 0.022)
                    tr = lerp(crimson[0], crimson_hi[0], 0.35 + ridge * 0.65)
                    tg_c = lerp(crimson[1], crimson_hi[1], 0.35 + ridge * 0.65)
                    tb = lerp(crimson[2], crimson_hi[2], 0.35 + ridge * 0.65)
                    r, g, b = blend(r, g, b, tr, tg_c, tb, a)

            # 9. Amber center laser-sight target dot (#f08c00) on the upper bridge (dead center 0, 0)
            if mr < 0.14:
                # Delicate hairline cross tick marks radiating from the laser dot
                d_hl_h = sd_capsule_axis_x(abs(mx), my, 0.042, 0.095, 0.0045)
                d_hl_v = sd_capsule_axis_y(mx, abs(my), 0.042, 0.095, 0.0045)
                d_hl = min(d_hl_h, d_hl_v)
                if d_hl < aa_half:
                    ah = clamp(0.5 - d_hl / aa) * 0.65
                    r, g, b = blend(r, g, b, amber[0], amber[1], amber[2], ah)

                # Focused amber laser bloom
                ag = math.exp(-mr * mr * 650.0) * 0.72
                r, g, b = blend(r, g, b, amber[0], amber[1], amber[2], ag)

                # Crisp amber laser dot (no bulky dark outline so it reads as an optic reticle)
                d_dot = mr - 0.021
                if d_dot < aa_half:
                    ad = clamp(0.5 - d_dot / aa)
                    hot = 1.0 - clamp(mr / 0.021)
                    dr = lerp(amber[0], amber_hi[0], hot * 0.78)
                    dg = lerp(amber[1], amber_hi[1], hot * 0.78)
                    db = lerp(amber[2], amber_hi[2], hot * 0.78)
                    r, g, b = blend(r, g, b, dr, dg, db, ad)

            raw[pos] = int(clamp(r, 0.0, 255.0) + 0.5)
            raw[pos + 1] = int(clamp(g, 0.0, 255.0) + 0.5)
            raw[pos + 2] = int(clamp(b, 0.0, 255.0) + 0.5)
            raw[pos + 3] = 255
            pos += 4

    return bytes(raw)


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def write_png(path: str, width: int, height: int, raw_scanlines: bytes) -> None:
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    compressed = zlib.compress(raw_scanlines, level=9)
    png_bytes = (
        PNG_SIGNATURE
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", compressed)
        + _png_chunk(b"IEND", b"")
    )
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png_bytes)


def verify_png(path: str, expected_w: int, expected_h: int) -> dict:
    with open(path, "rb") as f:
        data = f.read()
    if not data.startswith(PNG_SIGNATURE):
        raise ValueError(f"{path}: invalid PNG signature")
    # Parse first chunk (must be IHDR)
    length, chunk_type = struct.unpack(">I4s", data[8:16])
    if chunk_type != b"IHDR" or length != 13:
        raise ValueError(f"{path}: missing/invalid IHDR chunk")
    w, h, bit_depth, color_type = struct.unpack(">IIBB", data[16:26])
    if w != expected_w or h != expected_h:
        raise ValueError(f"{path}: expected {expected_w}x{expected_h}, got {w}x{h}")
    if bit_depth != 8 or color_type != 6:
        raise ValueError(f"{path}: expected 8-bit RGBA, got depth={bit_depth} color={color_type}")
    return {"path": path, "width": w, "height": h, "bytes": len(data)}


def main() -> None:
    specs = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, False),
    ]
    results = []
    for filename, size, maskable in specs:
        out_path = os.path.join(OUT_DIR, filename)
        raw = render_icon(size, maskable=maskable)
        write_png(out_path, size, size, raw)
        info = verify_png(out_path, size, size)
        results.append(info)
        print(f"OK {filename}: {info['width']}x{info['height']} RGBA, {info['bytes']} bytes -> {out_path}")
    print(f"Generated and verified {len(results)} PWA icons successfully.")


if __name__ == "__main__":
    main()
