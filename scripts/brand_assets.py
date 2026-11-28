"""Build the Arab Parliament launcher icons and native splash emblem from the 400px seal."""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "parliament-logo-hd.png"
NAVY = (0, 45, 91, 255)
SPLASH_NAVY = (0, 26, 54, 255)
RES = ROOT / "android" / "app" / "src" / "main" / "res"

DENSITIES = {
    "mdpi": 1,
    "hdpi": 1.5,
    "xhdpi": 2,
    "xxhdpi": 3,
    "xxxhdpi": 4,
}


def load_seal() -> Image.Image:
    return Image.open(SOURCE).convert("RGBA")


def circular(image: Image.Image) -> Image.Image:
    image = image.convert("RGBA")
    mask = Image.new("L", image.size, 0)
    inset = max(1, image.size[0] // 80)
    ImageDraw.Draw(mask).ellipse((inset, inset, image.size[0] - inset - 1, image.size[1] - inset - 1), fill=255)
    image.putalpha(ImageChops.multiply(image.getchannel("A"), mask))
    return image


def scaled_seal(size: int) -> Image.Image:
    return circular(load_seal().resize((size, size), Image.Resampling.LANCZOS))


def sharp_seal(size: int) -> Image.Image:
    """Full wreath, resized from the 400px master. Sharpen only when enlarging."""
    source = load_seal()
    if source.size == (size, size):
        return source
    image = source.resize((size, size), Image.Resampling.LANCZOS)
    if size > source.size[0]:
        image = image.filter(ImageFilter.UnsharpMask(radius=1.1, percent=70, threshold=2))
    return image


def compose(size: int, seal_ratio: float, background: tuple[int, int, int, int] | None) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), background or (0, 0, 0, 0))
    inner = max(1, int(size * seal_ratio))
    seal = scaled_seal(inner)
    offset = (size - inner) // 2
    canvas.paste(seal, (offset, offset), seal)
    return canvas


def monochrome(size: int) -> Image.Image:
    seal = scaled_seal(max(1, int(size * 0.62)))
    out = Image.new("RGBA", seal.size, (0, 0, 0, 0))
    pixels = []
    for red, green, blue, alpha in seal.getdata():
        ink = (alpha / 255) * (1 - (red + green + blue) / (255 * 3))
        pixels.append((255, 255, 255, int(max(0, min(1, ink)) * 255)))
    out.putdata(pixels)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    offset = (size - seal.size[0]) // 2
    canvas.paste(out, (offset, offset), out)
    return canvas


def save_webp(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=95, method=6)


def main() -> None:
    assets = ROOT / "assets"
    compose(1024, 0.86, NAVY).convert("RGB").save(assets / "icon.png", "PNG")
    compose(512, 0.62, None).save(assets / "android-icon-foreground.png", "PNG")
    Image.new("RGBA", (512, 512), NAVY).save(assets / "android-icon-background.png", "PNG")
    monochrome(432).save(assets / "android-icon-monochrome.png", "PNG")
    compose(48, 0.86, NAVY).save(assets / "favicon.png", "PNG")
    sharp_seal(1024).save(assets / "splash-icon.png", "PNG")
    load_seal().save(assets / "parliament-logo.png", "PNG")
    # Logical splash size is 280. Suffixes stop Android treating the file as mdpi and blowing it up.
    for scale, suffix in ((1, ""), (2, "@2x"), (3, "@3x"), (4, "@4x")):
        sharp_seal(280 * scale).save(assets / f"parliament-seal{suffix}.png", "PNG")

    for name, scale in DENSITIES.items():
        folder = RES / f"mipmap-{name}"
        save_webp(compose(round(48 * scale), 0.86, NAVY), folder / "ic_launcher.webp")
        save_webp(compose(round(48 * scale), 0.86, NAVY), folder / "ic_launcher_round.webp")
        save_webp(Image.new("RGBA", (round(108 * scale), round(108 * scale)), NAVY), folder / "ic_launcher_background.webp")
        save_webp(compose(round(108 * scale), 0.62, None), folder / "ic_launcher_foreground.webp")
        save_webp(monochrome(round(108 * scale)), folder / "ic_launcher_monochrome.webp")
        # Android 12+ shows only the center of this icon. Keep the whole seal inside that circle.
        splash_canvas = compose(round(288 * scale), 0.46, SPLASH_NAVY)
        splash = RES / f"drawable-{name}" / "splashscreen_logo.png"
        splash.parent.mkdir(parents=True, exist_ok=True)
        splash_canvas.save(splash, "PNG")


if __name__ == "__main__":
    main()
