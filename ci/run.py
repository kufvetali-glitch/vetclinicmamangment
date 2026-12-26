import subprocess as S,re,time,os
os.makedirs('shots',exist_ok=True)
def adb(*a): return S.run(['adb',*a],capture_output=True).stdout
def shot(n): open(f'shots/{n}.png','wb').write(adb('exec-out','screencap','-p'))
def ui():
    print(adb('shell','uiautomator','dump','/sdcard/u.xml'),flush=True); return adb('exec-out','cat','/sdcard/u.xml').decode('utf8','ignore')
def tap(pat,tries=20):
    for _ in range(tries):
        x=ui()
        for n in re.findall(r'<node[^>]*>',x):
            if re.search(pat,n):
                a=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups())); adb('shell','input','tap',str((a[0]+a[2])//2),str((a[1]+a[3])//2)); print('tapped',pat,a); return True
        time.sleep(2)
    print('NOT FOUND',pat,flush=True); open(f'shots/ui-{int(time.time())}.xml','w').write(x); return False
print(adb('install','-r','app.apk').decode())
for n,wait in ((1,30),(2,16),(3,16)):
    adb('shell','rm','-f','/sdcard/u.xml'); adb('shell','am','force-stop','iq.vetpro.clinic'); adb('shell','am','start','-n','iq.vetpro.clinic/.MainActivity')
    if n==1: time.sleep(8); shot('1-app')
    time.sleep(wait); shot(f'{n}-print')
    tap('printspooler:id/print_button|content-desc="Save to PDF"',4); time.sleep(5); shot(f'{n}-save')
    tap('resource-id="android:id/button1"|text="SAVE"|text="Save"',4); time.sleep(6); shot(f'{n}-after')
    if n==1: adb('shell','input','keyevent','4'); time.sleep(3); shot('1-back')
print(adb('shell','ls','-la','/sdcard/Download','/sdcard/Documents').decode())
adb('pull','/sdcard/Download','shots/'); 
open('shots/log.txt','wb').write(adb('logcat','-d','-t','3000'))
