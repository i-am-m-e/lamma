"""An original little kitchen tune for Lamma: oud, a soft qanun and light hand drums, in maqam Ajam on G,
the bright one (the major scale). Everything is made from scratch here; no samples. The first and last LEAD seconds repeat the other end of the loop, so the app can loop
between them (src/audio/music.ts) however a phone pads the file. Usage: kitchen_tune.py out.wav,
then: afconvert -f m4af -d aac@44100 -b 64000 out.wav public/music/kitchen.m4a"""
import sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
SR=44100; BPM=104; E8=60/BPM/2; BARS=24; rng=np.random.default_rng(7)
N=int(round(BARS*8*E8*SR)); TAIL=SR*3
# cents above G: G, A, B, C, D, E, F sharp
CENTS=[0,200,400,500,700,900,1100]; G3=196.0
def hz(deg,octave=0):
    k=deg-1; o,k=divmod(k,7); return G3*2**(octave+o)*2**(CENTS[k]/1200)
def bp(x,lo,hi,o=2): return sosfilt(butter(o,[lo,hi],'bandpass',fs=SR,output='sos'),x)
def lp(x,hi,o=2): return sosfilt(butter(o,hi,'lowpass',fs=SR,output='sos'),x)
def pluck(f,dur,bright,decay):
    """Karplus-Strong string, tuned with a fractional delay."""
    n=int(dur*SR); p=SR/f-0.5; k=int(p); a=(1-(p-k))/(1+(p-k))
    ex=np.zeros(n); b=lp(rng.uniform(-1,1,k+1),bright); pick=max(1,int(k*0.17)); b=b-0.6*np.roll(b,pick); ex[:k+1]=b/np.max(np.abs(b))
    g=decay**(1/f/1.0); # same fade in seconds for every note
    # y[n]=x[n]+g*allpass(avg(y))  ->  one difference equation
    num=np.array([1,a]); den=np.zeros(k+3); den[0]=1; den[1]=a
    den[k]-=g*0.5*a; den[k+1]-=g*0.5*(1+a); den[k+2]-=g*0.5
    y=lfilter(num,den,ex); y*=np.minimum(1,np.arange(n)/60); y[-900:]*=np.linspace(1,0,900); return y
def oud(f,dur,vel):
    y=pluck(f,dur,3000+1800*vel,0.10)+0.8*pluck(f*2**(1.5/1200),dur,2800+1600*vel,0.10)
    body=y+0.7*bp(y,90,220)+0.35*bp(y,320,620); tick=bp(rng.normal(0,1,len(y)),900,2600)*np.exp(-np.arange(len(y))/(0.006*SR))*0.10
    return lp(body*0.5+tick,5600)*vel
def qanun(f,dur,vel): return (pluck(f,dur,6000,0.05)+0.7*pluck(f*2**(1.5/1200),dur,6000,0.05))*0.35*vel
def dum(vel): t=np.arange(int(.38*SR))/SR; return np.sin(2*np.pi*(78*t+22*0.03*(1-np.exp(-t/0.03))))*np.exp(-t/0.11)*vel+bp(rng.normal(0,1,len(t)),150,500)*np.exp(-t/0.012)*0.15*vel
def tak(vel): t=np.arange(int(.14*SR))/SR; return bp(rng.normal(0,1,len(t)),1400,4200)*np.exp(-t/0.018)*0.5*vel+np.sin(2*np.pi*410*t)*np.exp(-t/0.02)*0.22*vel
def riq(vel): t=np.arange(int(.16*SR))/SR; return bp(rng.normal(0,1,len(t)),6200,10500)*np.exp(-t/0.035)*0.35*vel
def bus(): return np.zeros(N+TAIL)
def put(b,at,y,swing=0.0):
    i=max(0,int((at*E8+swing)*SR)); b[i:i+len(y)]+=y[:len(b)-i]
# the tune, one figure an eighth: a number is a step of the scale, 0 the C below, '.' holds, '-' rests
TUNE=["5 . 3 5 6 . 5 3","4 . 2 4 5 . 4 2","3 4 5 3 4 . 3 2","1 . 3 . 1 . - -",
      "5 . 3 5 6 . 5 3","4 . 2 4 5 . 4 2","3 2 1 2 3 4 2 0","1 . . . 1 . - -",
      "8 . 7 8 6 . 5 .","6 . 5 6 4 . 3 .","4 5 6 4 5 . 3 .","2 3 4 3 2 . - -",
      "8 . 7 8 6 . 5 .","6 7 8 6 5 . 3 .","4 3 2 4 3 2 1 2","1 . 5 . 1 . - -",
      "3 . 3 4 5 . . .","- - 5 6 5 4 3 .","2 . 2 3 4 . . .","- - 4 5 4 3 2 .",
      "3 . 3 4 5 . 6 .","8 . 6 . 5 . 3 .","4 . 6 4 3 . 5 3","2 . 0 2 1 . - -"]
LOW=[1,5,1,1, 1,5,5,1, 1,4,4,5, 1,1,5,1, 1,1,5,5, 1,1,4,5]   # what the low strings hold under each bar
ANSWER={17,19}                                             # bars the qanun plays by itself, answering the oud
O,Q,P,R=bus(),bus(),bus(),bus()
seq=' '.join(TUNE).split(); i=0
while i<len(seq):
    if seq[i] in '-.': i+=1; continue
    j=i+1
    while j<len(seq) and seq[j]=='.': j+=1
    L=j-i; deg=int(seq[i]); f=hz(deg); hum=rng.normal(0,0.006); v=(0.95 if i%8==0 else 0.8 if i%2==0 else 0.66)*rng.uniform(.93,1.05)
    if i//8 in ANSWER: put(Q,i,qanun(f*2,1.1,1.5),hum); i=j; continue
    if i%8==0 and L>=2 and rng.random()<0.45: put(O,i,oud(hz(deg+1),0.12,0.4),hum-0.05)       # a quick note from above
    if L>=4 and deg!=1:                                                                      # a soft tremolo on long notes
        for k in range(L*2): put(O,i+k/2,oud(f,E8*1.6,v*(0.8-0.35*np.sin(np.pi*k/(L*2)))),hum)
    else: put(O,i,oud(f,E8*L+0.55,v),hum)
    if i>=64 and i%2==0: put(Q,i,qanun(f*2,1.1,0.8 if i%4==0 else 0.5),hum+0.01)                                # the qanun joins for the second half
    i=j
for bar in range(BARS):                                                                      # low strings under it
    d=LOW[bar]; put(O,bar*8,oud(hz(d,-1 if d<4 else -2),1.6,0.5)); put(O,bar*8+4,oud(hz(d+4,-2 if d+4>7 else -1) if d<4 else hz(d,-1),1.1,0.34))
for bar in range(BARS):                                                                      # maqsum: DUM tak - tak DUM - tak -
    if bar==0: continue
    b=bar*8; full=bar>=4
    for at,y in ((0,dum(.85)),(1,tak(.42)),(3,tak(.5)),(4,dum(.7)),(6,tak(.55))): put(P,b+at,y,rng.normal(0,.004))
    if full:
        for at in (2,5,7): put(P,b+at,tak(.14),rng.normal(0,.005))
        for at in range(0,8,2): put(R,b+at,riq(.30 if at%4 else .18),rng.normal(0,.004))
def loop(b): b=b.copy(); b[:TAIL]+=b[N:N+TAIL]; return b[:N]                                   # the end rings on into the start
def room(x,sec,mix):
    n=int(sec*SR); ir=rng.normal(0,1,(n,2))*np.exp(-np.arange(n)/(sec*SR/5))[:,None]; ir=np.stack([lp(ir[:,c],3800) for c in (0,1)],1); ir/=np.sqrt((ir**2).sum(0))
    wet=np.stack([fftconvolve(np.concatenate([x,x]),ir[:,c])[N:2*N] for c in (0,1)],1); return x[:,None]*(1-mix)+wet*mix
O,Q,P,R=map(loop,(O,Q,P,R))
pan=lambda y,p: y*np.array([np.cos((p+1)*np.pi/4),np.sin((p+1)*np.pi/4)])*1.2
mix=pan(room(O,1.1,.22),-.12)*1.0+pan(room(Q,1.5,.35),.35)*2.1+pan(room(P,.7,.16),.08)*.3+pan(room(R,.8,.2),.3)*1.6
mix=sosfilt(butter(2,55,'highpass',fs=SR,output='sos'),mix,axis=0); mix=np.tanh(mix/np.max(np.abs(mix))*1.9); mix*=.7/np.max(np.abs(mix))
LEAD=int(.5*SR)
sf.write(sys.argv[1],np.concatenate([mix[-LEAD:],mix,mix[:LEAD]]),SR)
rms=lambda y: 20*np.log10(np.sqrt((y**2).mean())+1e-9)
print(f'{N/SR:.1f}s peak {np.max(np.abs(mix)):.2f} rms {rms(mix):.1f} dB; oud {rms(O):.1f} qanun {rms(Q):.1f} drums {rms(P):.1f} riq {rms(R):.1f}; loop jump {np.max(np.abs(mix[0]-mix[-1])):.4f}')
# tuning check: is each string where it should be?
for d in (-3,1,3,5,8):
    y=pluck(hz(d),1.5,3000,.12)[2000:]; w=np.abs(np.fft.rfft(y*np.hanning(len(y)),2**19)); fr=np.fft.rfftfreq(2**19,1/SR); m=(fr>hz(d)*.94)&(fr<hz(d)*1.06); pk=fr[m][np.argmax(w[m])]; print(d,f'{1200*np.log2(pk/hz(d)):+.1f} cents')
