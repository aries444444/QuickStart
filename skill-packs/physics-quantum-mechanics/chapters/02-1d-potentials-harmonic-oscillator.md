# 一维势阱、隧穿与谐振子

## 势阱边界与宇称

定态方程为 $-\hbar^2\psi''/(2m)+V\psi=E\psi$。无限深方势阱内 $0<x<L$，势能为零。两端波函数为零，归一化后
$$\psi_n=\sqrt{2/L}\sin(n\pi x/L),\qquad E_n=\frac{\hbar^2\pi^2n^2}{2mL^2},\qquad n=1,2,\ldots$$
取 $n=0$ 只能得到零函数。阱宽加倍，基态能量降为原来的四分之一。

对称有限深方阱在 $|x|<a$ 内势为零，外部为 $V_0$。束缚态满足 $0<E<V_0$。令 $k=\sqrt{2mE}/\hbar$，$\kappa=\sqrt{2m(V_0-E)}/\hbar$。阱内选余弦或正弦，阱外选衰减指数。在 $x=a$ 令波函数及导数连续，得
$$k\tan(ka)=\kappa,\qquad -k\cot(ka)=\kappa.$$
两式分别对应偶态与奇态。有限势垒允许波函数伸入经典禁区。

## 狄拉克势阱与矩形势垒

对吸引势 $V=-g\delta(x)$，$g>0$，在原点两侧积分。波函数连续，导数满足
$$\psi'(0^+)-\psi'(0^-)=-\frac{2mg}{\hbar^2}\psi(0).$$
代入 $\psi=\sqrt\kappa\,e^{-\kappa|x|}$ 得唯一束缚态 $\kappa=mg/\hbar^2$，$E=-mg^2/(2\hbar^2)$。

设宽 $d$、高 $V_0$ 的矩形势垒两侧势能为零。对 $0<E<V_0$，匹配两界面得透射率
$$T=\frac{j_{\rm tr}}{j_{\rm in}}=\left[1+\frac{V_0^2\sinh^2(\kappa d)}{4E(V_0-E)}\right]^{-1}.$$
当 $\kappa d\gg1$，$T$ 正比于 $e^{-2\kappa d}$。若两侧波数不同，振幅比的模方还须乘出射与入射速度之比。

## 升降算符与相干态

对 $V=m\omega^2x^2/2$ 取 $a=(m\omega x+ip)/\sqrt{2m\hbar\omega}$，其厄米共轭为 $a^\dagger$。由 $[x,p]=i\hbar$ 得
$$[a,a^\dagger]=1,\qquad H=\hbar\omega(a^\dagger a+\tfrac12).$$
由 $a|0\rangle=0$ 求得高斯基态。$a|n\rangle=\sqrt n|n-1\rangle$，$a^\dagger|n\rangle=\sqrt{n+1}|n+1\rangle$，故 $E_n=\hbar\omega(n+1/2)$。

相干态满足 $a|\alpha\rangle=\alpha|\alpha\rangle$。逐项比较系数得
$$|\alpha\rangle=e^{-|\alpha|^2/2}\sum_{n=0}^{\infty}\frac{\alpha^n}{\sqrt{n!}}|n\rangle.$$
演化时 $\alpha(t)=\alpha(0)e^{-i\omega t}$。波包中心做简谐运动，宽度保持不变，且 $\Delta x\Delta p=\hbar/2$。
