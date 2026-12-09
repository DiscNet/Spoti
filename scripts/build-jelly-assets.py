"""Extract Jelly's required Unity texture slices during the Vercel build.
No original game archives are copied into the public output.
Optional JELLY_SOURCE_DIR points to a local copy for offline verification.
"""
import io
import os
import re
import struct
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen
from PIL import Image

BASE = "https://xr0nlqlj681ojctr.public.blob.vercel-storage.com/"
SIZES = {0: 209362416, 5: 40260480, 6: 5043840}
LOCAL = os.environ.get("JELLY_SOURCE_DIR")
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "dist/jelly/assets")
OUT.mkdir(parents=True, exist_ok=True)

# The latest successful production build already contains these generated
# images. Restore only the known output files, never the raw game archive.
# A complete validated set is staged before copying into the final output.
# For intentional source changes, set JELLY_REBUILD_ASSETS=1 or JELLY_SOURCE_DIR.
from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
from shutil import copyfile

ASSET_ORIGINS = (
    "https://www.vimobr.space/jelly/assets/",
    "https://spoti-b6htbeudb-kxlynn.vercel.app/jelly/assets/",
)
ASSET_MANIFEST = {
    "idle.png": (756,390), "run.png": (876,384),
    "air.png": (1150,1280), "fall.png": (920,960),
    "land.png": (1131,264), "small.png": (939,594),
    "long.png": (2048,462), "sky.webp": (4096,2048),
    "waves.png": (1024,1024), "bow.png": (2820,1521),
    "rocket-cast.png": (944,904), "rocket.png": (450,246),
    "rocket-fx.png": (2045,1197), "rocket-flame.png": (944,690),
    "death.png": (1800,1870), "water-death.png": (3736,1635),
    "celebration.png": (1020,420), "victory-triangle.png": (2048,1024),
    "menu/AbilityIconsSheet.png": (2048,2048),
    "menu/charSelect_Components.png": (1869,1086),
    "menu/panel-outline.png": (458,1086), "menu/panel-fill.png": (442,1086),
    "menu/join-outline.png": (452,411), "menu/join-fill.png": (450,410),
    "menu/team.png": (270,146), "menu/team-fill.png": (270,146),
    "menu/controller-hints.png": (75,166), "menu/slot-one.png": (75,54),
    "menu/slot-two.png": (75,56), "menu/slot-three.png": (75,56),
    "menu/ring.png": (170,170), "menu/confirm.png": (100,102),
    "menu/close.png": (101,102), "menu/arrow.png": (122,86),
    "menu/Clouds.png": (2500,1436), "menu/CloudsWithBG.png": (2500,1436),
}
for i in [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,21,22,23,24,25,26,27,29,30,31,32,33,34,36]:
    ASSET_MANIFEST[f"menu/ability-{i}.png"] = (340,292)
for label in ["play-en","online","invite-en","tutorial","settings-en","credits-en","language-en","exit-en","play-pt","invite-pt","settings-pt","credits-pt","language-pt","exit-pt"]:
    ASSET_MANIFEST[f"menu/label-{label}.png"] = (None,84)

def validate_asset(name, data, dimensions):
    with Image.open(io.BytesIO(data)) as im:
        expected_format = "WEBP" if name.endswith(".webp") else "PNG"
        if im.format != expected_format:
            raise ValueError(f"Incorrect image format for {name}")
        w,h = im.size
        ew,eh = dimensions
        if h != eh or (ew is not None and w != ew) or not 1 <= w <= 4096:
            raise ValueError(f"Incorrect image dimensions for {name}: {im.size}")
        im.verify()

def restore_published_assets():
    with TemporaryDirectory(prefix="jelly-assets-") as tmp:
        stage = Path(tmp)
        def restore(item):
            name, dimensions = item
            last = None
            for origin in ASSET_ORIGINS:
                try:
                    request = Request(origin+name, headers={"Accept":"image/png,image/webp", "Accept-Encoding":"identity"})
                    with urlopen(request, timeout=25) as response:
                        if response.status != 200:
                            raise IOError(f"HTTP {response.status}")
                        data = response.read(25*1024*1024+1)
                    if len(data)>25*1024*1024:
                        raise ValueError(f"Oversize asset: {name}")
                    validate_asset(name, data, dimensions)
                    dest = stage/name
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    dest.write_bytes(data)
                    return
                except Exception as exc:
                    last = exc
            raise RuntimeError(f"Unable to restore {name}: {last}")
        with ThreadPoolExecutor(max_workers=8) as executor:
            list(executor.map(restore, ASSET_MANIFEST.items()))
        for name in ASSET_MANIFEST:
            dest = OUT/name
            dest.parent.mkdir(parents=True, exist_ok=True)
            copyfile(stage/name, dest)
    print(f"Jelly: restored and validated {len(ASSET_MANIFEST)} published sprites and textures", flush=True)


def read_slice(number, offset, length):
    name = f"sharedassets{number}.assets.resS"
    size = SIZES[number]
    if offset < 0 or length <= 0 or offset + length > size:
        raise ValueError("Invalid texture slice")
    if LOCAL:
        path = Path(LOCAL) / name
        if path.stat().st_size != size:
            raise ValueError(f"Unexpected source size: {name}")
        with path.open("rb") as src:
            src.seek(offset)
            raw = src.read(length)
    else:
        last = None
        for attempt in range(3):
            try:
                req = Request(BASE + name, headers={"Range": f"bytes={offset}-{offset+length-1}", "Accept-Encoding":"identity"})
                with urlopen(req, timeout=60) as src:
                    expected = f"bytes {offset}-{offset+length-1}/{size}"
                    if src.status == 206 and src.headers.get("Content-Range","") == expected:
                        raw = src.read(length+1)
                    elif src.status == 200 and src.headers.get("Content-Length") == str(size):
                        # Only at build time: bounded streaming fallback if a CDN ignores Range.
                        left = offset
                        while left:
                            chunk = src.read(min(left, 1024*1024))
                            if not chunk:
                                raise IOError("Truncated source")
                            left -= len(chunk)
                        raw = src.read(length)
                    else:
                        raise IOError(f"Unexpected Blob response {src.status}: {src.headers.get('Content-Range')}")
                if len(raw) != length:
                    raise IOError("Truncated texture")
                break
            except Exception as exc:
                last = exc
                if attempt == 2:
                    raise RuntimeError(f"Could not read {name}: {last}") from exc
                time.sleep(1+attempt)
    if len(raw) != length:
        raise IOError("Incorrect texture slice length")
    return raw

def compressed(number, offset, w, h, bc7=True):
    raw = read_slice(number, offset, w*h)
    fourcc = b"DX10" if bc7 else b"DXT5"
    header = struct.pack("<7I11I",124,0x81007,h,w,len(raw),0,1,*([0]*11))
    header += struct.pack("<II4s5I",32,4,fourcc,0,0,0,0,0)
    header += struct.pack("<5I",0x1000,0,0,0,0)
    if bc7:
        header += struct.pack("<5I",98,3,0,1,0)
    return Image.open(io.BytesIO(b"DDS "+header+raw)).convert("RGBA").transpose(Image.Transpose.FLIP_TOP_BOTTOM)

def atlas(name, offset, w, h, fw, fh, cols, coords, bc7=True, allow_empty=False):
    src = compressed(0,offset,w,h,bc7)
    rows = (len(coords)+cols-1)//cols
    result = Image.new("RGBA",(fw*cols,fh*rows))
    for i,(x,y) in enumerate(coords):
        if min(x,y)<0 or x+fw>w or y+fh>h:
            raise ValueError(f"Invalid {name} frame {i}")
        frame = src.crop((x,h-y-fh,x+fw,h-y))
        if not allow_empty and frame.getchannel("A").getbbox() is None:
            raise ValueError(f"Empty {name} frame {i}")
        result.paste(frame,(i%cols*fw,i//cols*fh))
    result.save(OUT/(name+".png"), optimize=True)
    print("Jelly:",name,result.size,flush=True)

def grid(w,h,fw,fh,cols,count):
    return [(i%cols*fw,h-(i//cols+1)*fh) for i in range(count)]

def raw_texture(name,number,offset,w,h,mode):
    raw=read_slice(number,offset,w*h*len(mode))
    im=Image.frombytes(mode,(w,h),raw).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    if name=="sky":
        im.save(OUT/"sky.webp",lossless=True,method=4)
    else:
        im.save(OUT/(name+".png"),optimize=True)
    print("Jelly:",name,im.size,flush=True)

# MagnetGun: original Texture2D BC7, 1024 x 2048, sharedassets0.assets.resS.
def export_magnet():
    compressed(0,0x077fb7c0,1024,2048).save(OUT/"magnet.png",optimize=True)
    print("Jelly: MagnetGun atlas exported",flush=True)

if not LOCAL and os.environ.get("JELLY_REBUILD_ASSETS") != "1":
    try:
        restore_published_assets()
        try:
            request = Request(ASSET_ORIGINS[0]+"magnet.png",headers={"Accept-Encoding":"identity"})
            with urlopen(request,timeout=15) as response:
                data=response.read(8*1024*1024)
            validate_asset("magnet.png",data,(1024,2048))
            (OUT/"magnet.png").write_bytes(data)
        except Exception:
            export_magnet()
    except Exception as exc:
        print(f"Jelly: published image recovery unavailable ({exc}); trying source extraction",flush=True)
    else:
        sys.exit(0)
export_magnet()
atlas("idle",0x09e5fe00,1024,512,189,130,4,[(0,382),(190,382),(378,382),(567,382),(756,382),(0,252),(189,252),(378,252),(567,252),(756,252),(0,122),(189,122)])
atlas("run",0x031c4060,1024,512,292,128,3,[(0,384),(292,384),(584,384),(0,256),(292,256),(584,256),(0,128)])
atlas("air",0x09685c20,2048,1024,230,320,5,grid(2048,1024,230,320,8,17))
atlas("fall",0x0af0d9b0,1024,1024,230,320,4,grid(1024,1024,230,320,4,11))
atlas("land",0x09a85c60,1024,1024,377,132,3,grid(1024,1024,377,132,2,6))
raw_texture("small",0,0x0ac37d80,939,594,"RGBA")
raw_texture("long",6,0,2048,462,"RGBA")
raw_texture("sky",5,0xe65380,4096,2048,"RGB")
compressed(5,0xc65380,1024,1024,False).save(OUT/"waves.png",optimize=True)
# Original character selection artwork. Export the atlas and its actual sprite
# rectangles, not painted replacements. UI Alpha8 is the Unity material mask.
menu = OUT/"menu"
menu.mkdir(exist_ok=True)
icons = compressed(0,0x039db810,2048,2048)
icons.save(menu/"AbilityIconsSheet.png",optimize=True)
for i in [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,21,22,23,24,25,26,27,29,30,31,32,33,34,36]:
    x,y = (i%6)*340,(i//6)*292
    icons.crop((x,y,x+340,y+292)).save(menu/f"ability-{i}.png",optimize=True)
mask=Image.frombytes("L",(1869,1086),read_slice(0,0x082c1740,1869*1086)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
ui=Image.new("RGBA",mask.size,"white")
ui.putalpha(mask)
ui.save(menu/"charSelect_Components.png",optimize=True)
# Alpha-mask regions from the original sheet (top-left pixel coordinates).
for name,box in {
    "panel-outline":(0,0,458,1086),"panel-fill":(464,0,906,1086),
    "join-outline":(914,664,1366,1075),"join-fill":(1390,665,1840,1075),
    "team":(914,108,1184,254),"team-fill":(914,108,1184,254),
    "controller-hints":(912,380,987,546),"slot-one":(912,380,987,434),"slot-two":(912,434,987,490),"slot-three":(912,490,987,546),
    "ring":(1016,382,1186,552),"confirm":(1654,304,1754,406),
    "close":(1759,303,1860,405),"arrow":(1706,562,1828,648)
}.items():
    ui.crop(box).save(menu/(name+".png"),optimize=True)
compressed(0,0x0366eb30,2500,1436).save(menu/"Clouds.png",optimize=True)
compressed(0,0x0551e600,2500,1436).save(menu/"CloudsWithBG.png",optimize=True)
# BowTransform sprites 0..16 are the transformation; sprite 17 is the projectile.
atlas("bow",0x0b0ff320,4096,2048,470,507,6,grid(4096,2048,470,507,8,18))
# RemoteRocket animation asset 2089 and sprite rectangles from the supplied archive.
atlas("rocket-cast",0x01ea6600,1024,1024,236,226,4,grid(1024,1024,236,226,4,13))
atlas("rocket",0x0aa27f10,512,256,150,123,3,[(0,133),(150,133),(300,133),(0,10),(150,10),(300,10)])
print("Jelly remote rocket resources ready",flush=True)
print("Jelly menu and bow resources ready",flush=True)
# MineExplosion AnimationData 2086, referenced by the Missile prefab.
atlas("rocket-fx",0x01666a00,2048,2048,409,399,5,[(0,1649),(409,1649),(818,1649),(1227,1649),(1636,1649),(0,1252),(409,1250),(818,1250),(1227,1250),(1636,1250),(0,851),(409,851),(818,851),(1227,851),(1636,851)])
# RocketEngineFire2, Texture2D 139, original Sprite rectangles.
atlas("rocket-flame",0x04a9ed80,1024,1024,236,230,4,[(0,793),(236,793),(472,793),(708,793),(0,562),(236,562),(472,562),(708,562),(0,332),(236,331),(472,331)])
# DeathEffect 2081: death2_1 through death2_19; final blank frames are intentional.
atlas("death",0x04f49090,2048,2048,450,374,4,grid(2048,2048,450,374,4,20)[1:],allow_empty=True)
# WaterSplash 2097, original DXT5, including the three-pixel offset in frame 10.
water_coords=grid(4096,2048,467,545,8,23)
water_coords[10]=(931,958)
atlas("water-death",0x0591bf20,4096,2048,467,545,8,water_coords,bc7=False)
atlas("celebration",0x0a467f10,1024,512,204,140,5,grid(1024,512,204,140,5,11))
# Original triangle Sprite 604, Texture2D 112.
compressed(0,0x01466a00,2048,1024,False).save(OUT/"victory-triangle.png",optimize=True)
print("Jelly textures ready",flush=True)


# Original hand-drawn TMP glyphs: texture 225, Alpha8, verified against the
# supplied exported atlas and the local sharedassets0.assets.resS (offset 0).
# Generate only the menu's label masks; no font binary or new dependencies.
from PIL import ImageDraw, ImageChops
label_atlas = Image.frombytes("L",(1024,1024),read_slice(0,0,1024*1024)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
glyph_boxes = {
 "A":(770,680,853,790),"B":(710,218,791,332),"C":(875,450,954,563),
 "D":(465,294,550,405),"E":(624,218,710,331),"F":(874,218,951,331),
 "G":(706,100,786,218),"H":(550,334,635,445),"I":(978,794,1024,909),
 "J":(800,332,879,445),"K":(333,638,413,754),"L":(880,334,954,445),
 "M":(350,364,460,480),"N":(270,92,359,205),"O":(374,250,463,363),
 "P":(541,180,625,291),"Q":(286,755,377,880),"R":(548,565,636,679),
 "S":(729,795,820,907),"T":(265,325,350,438),"U":(550,448,635,563),
 "V":(453,17,538,133),"W":(264,207,370,319),"X":(719,335,799,445),
 "Y":(460,548,545,660),"Z":(461,413,548,520),
}
def main_menu_glyph(box):
    src=label_atlas.crop(box).point(lambda p:255 if p>=112 else 0)
    # Retain the largest connected glyph, ignoring any neighboring atlas padding.
    w,h=src.size
    points=set((x,y) for y in range(h) for x in range(w) if src.getpixel((x,y)))
    largest=[]
    while points:
        root=points.pop()
        component=[root]
        stack=[root]
        while stack:
            x,y=stack.pop()
            for p in ((x+1,y),(x-1,y),(x,y+1),(x,y-1),(x+1,y+1),(x-1,y-1),(x+1,y-1),(x-1,y+1)):
                if p in points:
                    points.remove(p)
                    stack.append(p)
                    component.append(p)
        if len(component)>len(largest): largest=component
    if not largest: raise ValueError("Empty menu glyph")
    alpha=Image.new("L",(w,h))
    for p in largest: alpha.putpixel(p,255)
    alpha=alpha.crop(alpha.getbbox())
    return alpha.resize((max(1,round(alpha.width*60/alpha.height)),60),Image.Resampling.LANCZOS)
menu_glyphs={c:main_menu_glyph(box) for c,box in glyph_boxes.items()}
def main_menu_word(text):
    parts=[]
    for ch in text:
        if ch==" ":
            parts.append(Image.new("L",(24,84)))
            continue
        if ch=="-":
            alpha=Image.new("L",(25,84))
            ImageDraw.Draw(alpha).rounded_rectangle((0,42,24,49),3,fill=255)
            parts.append(alpha)
            continue
        g=menu_glyphs[{"Ç":"C","Õ":"O","É":"E"}.get(ch,ch)]
        alpha=Image.new("L",(g.width+2,84))
        alpha.paste(g,(1,14))
        d=ImageDraw.Draw(alpha)
        m=g.width//2
        if ch=="Ç":d.line([(m,72),(m-2,76),(m+4,78),(m+1,82),(m-5,82)],fill=255,width=4)
        elif ch=="Õ":d.line([(m-11,9),(m-7,4),(m,5),(m+7,8),(m+11,3)],fill=255,width=4)
        elif ch=="É":d.line([(m-4,10),(m+8,2)],fill=255,width=5)
        parts.append(alpha)
    result=Image.new("L",(sum(p.width for p in parts)+7*(len(parts)-1),84))
    x=0
    for p in parts:
        result.paste(p,(x,0))
        x+=p.width+7
    out=Image.new("RGBA",result.size,"white")
    out.putalpha(result)
    return out
main_labels={
 "play-en":"PLAY","online":"ONLINE","invite-en":"INVITE FRIEND","tutorial":"TUTORIAL",
 "settings-en":"SETTINGS","credits-en":"CREDITS","language-en":"EN","exit-en":"EXIT",
 "play-pt":"JOGAR","invite-pt":"CONVIDAR AMIGO","settings-pt":"OPÇÕES",
 "credits-pt":"CRÉDITOS","language-pt":"PT-BR","exit-pt":"SAIR"
}
for name,label in main_labels.items():
    word=main_menu_word(label)
    word.save(menu/("label-"+name+".png"),optimize=True)
print("Original MainMenu label masks ready",flush=True)
