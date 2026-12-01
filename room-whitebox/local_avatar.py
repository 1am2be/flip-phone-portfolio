"""Network-free PIXEL ME avatar generator.

The published WorkBuddy sandbox has no outbound access to external image
models, so PIXEL ME keeps a fully local generation path. It samples the
visitor's photo for hair / skin / outfit colours, then re-colours the
project's own 192x240 transparent pixel sprite. The uploaded photo is never
written to disk and never leaves the request; only the rendered PNG is
returned, so the style and size always match the character on the flip
phone screen.
"""

from collections import Counter
from colorsys import hsv_to_rgb, rgb_to_hsv
from hashlib import sha256
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps

SPRITE = Path(__file__).resolve().parent / "assets" / "pixel-me-sample.png"

DEFAULT_PALETTE = {
    "hair": (72, 45, 60),
    "skin": (253, 221, 201),
    "outfit": (179, 19, 87),
}

# 描述里的穿搭关键词可以覆盖从照片取到的衣服颜色，让「穿搭描述」真正生效。
OUTFIT_WORDS = (
    (("牛仔", "丹宁", "denim", "jeans"), (64, 98, 154)),
    (("粉红", "粉色", "玫粉", "粉色系", "pink"), (234, 112, 158)),
    (("天蓝", "浅蓝", "sky blue", "light blue"), (108, 168, 216)),
    (("红色", "大红", "红裙", "red"), (210, 52, 66)),
    (("蓝色", "藏青", "blue", "navy"), (56, 102, 190)),
    (("绿色", "墨绿", "green"), (62, 146, 98)),
    (("紫色", "香芋紫", "purple", "violet"), (136, 86, 186)),
    (("黄色", "鹅黄", "yellow"), (230, 190, 66)),
    (("橘色", "橙色", "orange"), (230, 134, 54)),
    (("黑色", "black"), (58, 56, 66)),
    (("白色", "奶白", "white"), (232, 228, 222)),
    (("灰色", "灰色系", "grey", "gray"), (142, 146, 156)),
    (("棕色", "咖啡色", "brown"), (134, 92, 68)),
)

HAIR_WORDS = (
    (("金发", "blonde", "blond"), (216, 180, 108)),
    (("银发", "白发", "silver hair", "white hair"), (196, 198, 208)),
    (("红发", "red hair"), (168, 70, 62)),
    (("蓝发", "blue hair"), (72, 108, 180)),
    (("棕发", "brown hair"), (120, 78, 56)),
)

CLIP_COLORS = (
    (255, 224, 108),  # 星星发夹 · 奶黄
    (146, 226, 255),  # 冰蓝
    (255, 158, 204),  # 玫粉
)
CLIP_ANCHORS = ((122, 38), (60, 44), (130, 64))
CLIP_BLOCKS = (
    "  #  ",
    " ### ",
    "#####",
    " ### ",
    "  #  ",
)


def _clamp(value, low=0, high=255):
    return int(max(low, min(high, value)))


def _scale(color, factor):
    return tuple(_clamp(channel * factor) for channel in color)


def _median(colors, fallback):
    if not colors:
        return fallback
    channels = [sorted(color[i] for color in colors) for i in range(3)]
    return tuple(channel[len(channel) // 2] for channel in channels)


def _bright_median(colors, fallback, keep=0.5):
    """Median of the brighter half — shadows and background should not win."""
    if not colors:
        return fallback
    ordered = sorted(colors, key=lambda c: max(c))
    return _median(ordered[max(0, int(len(ordered) * (1 - keep))):], fallback)


def _is_skin(r, g, b):
    """A conservative skin filter; excludes red fabric and dark backgrounds."""
    if r < 95 or not (r > g > b) or r - g < 10:
        return False
    if g < 0.55 * r or b < 0.38 * r:
        return False
    _, saturation, value = rgb_to_hsv(r / 255, g / 255, b / 255)
    return 0.12 < saturation < 0.65 and value > 0.38


def _sample_photo(raw):
    """Return hair / skin / outfit RGB sampled around the detected face."""
    with Image.open(BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as source:
        image = ImageOps.exif_transpose(source).convert("RGB")
    image.thumbnail((320, 320), Image.Resampling.BILINEAR)
    width, height = image.size
    pixels = image.load()
    step = 2

    skin_points = []
    for y in range(0, height, step):
        for x in range(0, width, step):
            color = pixels[x, y]
            if y < height * 0.62 and _is_skin(*color):
                skin_points.append((x, y, color))

    if len(skin_points) >= 24:
        # 肤色像素可能在背景墙上也出现，取最密集的一簇当作脸，而不是全图中位数。
        bins = Counter((x // 16, y // 16) for x, y, _ in skin_points)
        peak_x, peak_y = bins.most_common(1)[0][0]
        cluster = [point for point in skin_points
                   if abs(point[0] // 16 - peak_x) <= 1 and abs(point[1] // 16 - peak_y) <= 1]
        xs = sorted(point[0] for point in cluster)
        ys = sorted(point[1] for point in cluster)
        cx, cy = xs[len(xs) // 2], ys[len(ys) // 2]
        spread = sorted(abs(x - cx) + abs(y - cy) for x, y, _ in cluster)
        radius = _clamp(spread[int(len(spread) * 0.65)], 12, int(min(width, height) * 0.22))
        face = [color for x, y, color in cluster
                if abs(x - cx) < radius * 1.5 and abs(y - cy) < radius * 1.5]
        skin = _bright_median(face, DEFAULT_PALETTE["skin"], 0.55)
    else:
        cx, cy = width / 2, height * 0.36
        radius = min(width, height) * 0.14
        skin = DEFAULT_PALETTE["skin"]

    def region(y0, y1, x0, x1, accept):
        found = []
        for y in range(max(0, int(y0)), min(height, int(y1)), step):
            for x in range(max(0, int(x0)), min(width, int(x1)), step):
                color = pixels[x, y]
                if accept(color):
                    found.append(color)
        return found

    hair = _median(region(
        cy - radius * 2.4, cy - radius * 0.35,
        cx - radius * 1.5, cx + radius * 1.5,
        lambda c: rgb_to_hsv(*(v / 255 for v in c))[2] < 0.62 and not _is_skin(*c),
    ), DEFAULT_PALETTE["hair"])

    outfit = _bright_median(region(
        cy + radius * 1.35, cy + radius * 4.2,
        cx - radius * 1.25, cx + radius * 1.25,
        lambda c: not _is_skin(*c) and 0.28 < rgb_to_hsv(*(v / 255 for v in c))[1]
        and 0.42 < rgb_to_hsv(*(v / 255 for v in c))[2] < 0.96,
    ), DEFAULT_PALETTE["outfit"], 0.5)

    # 约束到可辨识的范围，避免背景色把小人染成纯黑或荧光色。
    def normalize(color, low_value, high_value, min_saturation=0.0):
        h, s, v = rgb_to_hsv(*(channel / 255 for channel in color))
        v = max(low_value, min(high_value, v))
        s = max(min_saturation, min(0.85, s))
        r, g, b = hsv_to_rgb(h, s, v)
        return (round(r * 255), round(g * 255), round(b * 255))

    return {
        "hair": normalize(hair, 0.16, 0.58),
        "skin": normalize(skin, 0.62, 0.98, 0.08),
        "outfit": normalize(outfit, 0.34, 0.86, 0.22),
    }


def _apply_words(description, palette):
    text = (description or "").lower()
    for words, color in OUTFIT_WORDS:
        if any(word in text for word in words):
            palette["outfit"] = color
            break
    for words, color in HAIR_WORDS:
        if any(word in text for word in words):
            palette["hair"] = color
            break
    return palette


def _recolor(sprite, palette, seed):
    width, height = sprite.size
    source = sprite.load()
    output = Image.new("RGBA", (width, height))
    target = output.load()
    face_x, face_y, face_rx, face_ry = 96, 103, 40, 44
    hair, skin, outfit = palette["hair"], palette["skin"], palette["outfit"]

    for y in range(height):
        for x in range(width):
            r, g, b, alpha = source[x, y]
            if alpha < 32:
                target[x, y] = (0, 0, 0, 0)
                continue
            h, s, v = rgb_to_hsv(r / 255, g / 255, b / 255)
            in_face = ((x - face_x) / face_rx) ** 2 + ((y - face_y) / face_ry) ** 2 <= 1

            if in_face and (v < 0.18 or (v > 0.86 and s < 0.2)):
                # 眼睛、眉毛和眼神光保持原样，不跟着发色跑。
                color = (r, g, b)
            elif v < 0.11:
                color = _scale(hair, 0.30)
            elif v >= 0.52 and s > 0.52:
                color = _scale(outfit, max(0.45, min(1.42, v / 0.70)))
            elif v > 0.88 and s < 0.34:
                color = _scale(skin, max(0.82, min(1.06, v / 0.99)))
            elif v > 0.60 and s < 0.46:
                base = _scale(skin, 0.88)
                color = tuple(_clamp(base[i] * 0.76 + outfit[i] * 0.24) for i in range(3))
            elif s > 0.20 and v < 0.55:
                color = _scale(hair, max(0.42, min(1.75, v / 0.28)))
            else:
                color = (r, g, b)
            target[x, y] = (*color, alpha)
    return output


def _add_clip(image, seed, digest):
    """A small deterministic Y2K hair clip so two visitors rarely match."""
    if seed % 4 == 3:
        return image
    anchor_x, anchor_y = CLIP_ANCHORS[seed % len(CLIP_ANCHORS)]
    color = CLIP_COLORS[(digest[0] // 64) % len(CLIP_COLORS)]
    shadow = _scale(color, 0.58)
    pixels = image.load()
    block = 3
    for row, pattern in enumerate(CLIP_BLOCKS):
        for column, cell in enumerate(pattern):
            if cell != "#":
                continue
            for dy in range(block):
                for dx in range(block):
                    px, py = anchor_x + column * block + dx, anchor_y + row * block + dy
                    if 0 <= px < image.width and 0 <= py < image.height and pixels[px, py][3] > 96:
                        edge = row in (0, len(CLIP_BLOCKS) - 1) or column in (0, 4)
                        pixels[px, py] = (*(shadow if edge else color), 255)
    return image


def build_avatar(photo, description=""):
    """Return a 192x240 transparent PNG as bytes; never stores the photo."""
    palette = _apply_words(description, _sample_photo(photo))
    digest = sha256(photo).digest()
    seed = digest[1]
    with Image.open(SPRITE) as sprite:
        image = _recolor(sprite.convert("RGBA"), palette, seed)
    image = _add_clip(image, seed, digest)
    output = BytesIO()
    image.save(output, "PNG", optimize=True)
    return output.getvalue()
