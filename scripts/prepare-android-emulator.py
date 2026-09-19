"""Isolated Android 14 test image; uses the installed SDK emulator."""
from pathlib import Path
import hashlib, urllib.request, zipfile
root=Path(__file__).resolve().parent.parent/'android-tooling'
root.mkdir(exist_ok=True)
archive=root/'android-34-x86_64.zip'
expected='5f6a249f9bc3b1b4c459b13ce2eb646c9680bed1'
image=root/'image'
if not (image/'x86_64'/'system.img').exists():
    if not archive.exists() or hashlib.file_digest(archive.open('rb'),'sha1').hexdigest()!=expected:
        with urllib.request.urlopen('https://dl.google.com/android/repository/sys-img/android/x86_64-34_r04.zip',timeout=60) as response, archive.open('wb') as out:
            size=0
            while block:=response.read(1024*1024):
                out.write(block);size+=len(block)
                if size%(100*1024*1024)==0: print(f'Downloaded {size//1024//1024} MiB',flush=True)
    if hashlib.file_digest(archive.open('rb'),'sha1').hexdigest()!=expected: raise RuntimeError('Android image checksum mismatch')
    image.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive) as z:
        for name in z.namelist():
            if not (image/name).resolve().is_relative_to(image.resolve()): raise RuntimeError('Archive path escapes image directory')
        z.extractall(image)
avds=root/'avd';avds.mkdir(exist_ok=True)
avd=avds/'SanyuApi34.avd';avd.mkdir(exist_ok=True)
(avds/'SanyuApi34.ini').write_text(f'avd.ini.encoding=UTF-8\npath={avd}\ntarget=android-34\n',encoding='utf8')
(avd/'config.ini').write_text(f'''AvdId=SanyuApi34
avd.ini.displayname=Sanyu API 34
image.sysdir.1={image/'x86_64'}
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=2
hw.ramSize=2048
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
hw.lcd.width=1080
hw.lcd.height=1920
hw.lcd.density=420
hw.keyboard=yes
disk.dataPartition.size=2G
showDeviceFrame=no
tag.id=default
tag.display=Default
''',encoding='utf8')
print('Isolated Android test image ready.',flush=True)
