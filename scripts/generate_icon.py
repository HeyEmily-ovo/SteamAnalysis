"""生成 Steam Analysis 的多尺寸 Windows ICO 图标。"""

from pathlib import Path

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "build" / "icon.ico"
SOURCE = ROOT / "src" / "assets" / "app-icon.png"


def create_icon(size: int = 512) -> Image.Image:
    with Image.open(SOURCE) as source:
        return ImageOps.fit(
            source.convert("RGBA"),
            (size, size),
            method=Image.Resampling.LANCZOS,
        )


def main() -> None:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    icon = create_icon()
    icon.save(
        OUTPUT,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(OUTPUT)


if __name__ == "__main__":
    main()
