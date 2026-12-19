# 系综、配分函数与涨落

## 微正则系综

固定 $E,V,N$，令 $\Omega$ 为窄能壳内可及微观态数。等概率假设给出玻尔兹曼熵 $S=k_B\ln\Omega$。两个弱耦合系统交换能量时，总态数为 $\Omega_1(E_1)\Omega_2(E-E_1)$。取对数再求极大，得两侧的 $(\partial S/\partial E)_{V,N}=1/T$ 相等。

若有 $N$ 个可区分的二能级粒子，其中 $n$ 个处于激发态，$\Omega=\binom Nn$。给定总能量只固定激发数，未指定哪些粒子被激发。

## 正则系综

固定 $T,V,N$。热库失去能量 $E_i$ 时熵变近似为 $-E_i/T$，故系统处于微观态 $i$ 的权重正比于 $e^{-\beta E_i}$，其中 $\beta=1/(k_BT)$。对不显含温度的能级，
$$Z=\sum_i e^{-\beta E_i},\qquad P_i=\frac{e^{-\beta E_i}}{Z},\qquad F=-k_BT\ln Z.$$
一次求导给出 $U=-\partial_\beta\ln Z$，再求一次得能量方差
$$\langle(E-U)^2\rangle=\partial_\beta^2\ln Z=k_BT^2C_V.$$
对能量为 $0,\epsilon$ 的单个二能级系统，$Z=1+e^{-\beta\epsilon}$，$U=\epsilon/(e^{\beta\epsilon}+1)$。高温下两个态等概率，内能趋于 $\epsilon/2$，热容趋于零。若按能级求和，须乘各级的简并度。

## 巨正则系综

系统还可与库交换粒子时，固定 $T,V,\mu$。化学势 $\mu=(\partial F/\partial N)_{T,V}$ 衡量增加粒子所需的自由能。按粒子数分组求和，
$$\Xi=\sum_{N=0}^\infty e^{\beta\mu N}Z_N,\qquad \langle N\rangle=\frac1\beta\partial_\mu\ln\Xi,\qquad \operatorname{Var}N=k_BT(\partial_\mu\langle N\rangle)_{T,V}.$$
均匀广延系统的巨势为 $-k_BT\ln\Xi=-pV$。这里 $N$ 可以涨落，固定的是化学势。把平均粒子数当作每个微观态的粒子数会漏掉涨落。

## 能量均分的限度

经典正则分布中，每个独立且取遍实轴的正二次项平均贡献 $k_BT/2$。例如 $\int e^{-\beta ax^2}\,dx$ 在全实轴上正比于 $\beta^{-1/2}$，对其对数取负导数即得结论。谐振子的动能和势能各占一项。

量子振子的能级间隔为 $\hbar\omega$。当 $k_BT\ll\hbar\omega$ 时，激发态概率按指数减小，平均能量趋于零点能 $\hbar\omega/2$，热容趋于零。此时用连续积分替代能级求和会高估热容。
