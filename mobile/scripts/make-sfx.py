# Generuje assets/sfx/*.wav (autorskie efekty zwierzaka). Użycie: python3 scripts/make-sfx.py assets/sfx
# Autorskie, syntetyczne efekty dźwiękowe zwierzaka (bez cudzych próbek). 22,05 kHz, mono, 16 bit.
import numpy as np, wave, sys, os
R=22050
rng=np.random.default_rng(7)
def env(n,a=0.005,d=None):
    t=np.arange(n)/R; a=max(1,int(a*R)); e=np.ones(n); e[:a]=np.linspace(0,1,a)
    d=d or n/R; e*=np.exp(-t/(d/5)); return e
def tone(f0,f1,dur,shape='sine',dec=None,vib=0):
    n=int(dur*R); t=np.arange(n)/R; f=np.linspace(f0,f1,n)+vib*np.sin(2*np.pi*7*t)*f0*0.03
    ph=2*np.pi*np.cumsum(f)/R
    w=np.sin(ph) if shape=='sine' else (np.sin(ph)+0.3*np.sin(2*ph)+0.12*np.sin(3*ph))
    return w*env(n,d=dec or dur)
def noise(dur,lp=0.2,dec=None):
    n=int(dur*R); x=rng.standard_normal(n); y=np.zeros(n); a=lp
    for i in range(1,n): y[i]=y[i-1]+a*(x[i]-y[i-1])
    return y/np.max(np.abs(y))*env(n,d=dec or dur)
def cat(*xs,gap=0.0):
    g=np.zeros(int(gap*R)); out=[]
    for x in xs: out+= [x,g]
    return np.concatenate(out)
def mix(*xs):
    n=max(len(x) for x in xs); o=np.zeros(n)
    for x in xs: o[:len(x)]+=x
    return o
def save(name,x,vol=0.55):
    x=x/np.max(np.abs(x))*vol
    fade=int(0.008*R); x[-fade:]*=np.linspace(1,0,fade)
    with wave.open(os.path.join(sys.argv[1],name+'.wav'),'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x*32767).astype('<i2').tobytes())
save('tap', tone(520,880,0.09,dec=0.09),0.4)                                   # miękkie „pyk”
save('ok', cat(tone(660,660,0.11,'warm'),tone(990,990,0.22,'warm')),0.45)       # dwutonowy dzwonek
save('eat', cat(*[noise(0.05,0.5)*0.9 for _ in range(3)],gap=0.045),0.5)        # chrupanie
save('splash', mix(noise(0.35,0.08), *[np.pad(tone(f,f*1.6,0.06),(int(d*R),0)) for f,d in [(700,0),(900,.07),(800,.15),(1100,.22)]]),0.45)  # chlup + bąbelki
save('squeak', tone(1400,2100,0.16,'warm',vib=1),0.35)                          # piszczałka zabawki
save('coin', cat(tone(1320,1320,0.06,'warm'),tone(1760,1760,0.25,'warm')),0.4)  # moneta
save('dig', cat(*[noise(0.07,0.12)*0.8 for _ in range(2)],gap=0.05),0.5)        # szuranie w ziemi
save('happy', cat(tone(600,900,0.08,'warm'),tone(750,1150,0.12,'warm',vib=1),gap=0.02),0.42)  # radosne „ćwir” zwierzaka
save('bounce', tone(300,160,0.12,'warm'),0.5)                                   # odbicie piłki
save('surprise', cat(*[tone(f,f,0.09,'warm') for f in (660,830,990)],tone(1320,1320,0.35,'warm')),0.42)  # fanfara niespodzianki
