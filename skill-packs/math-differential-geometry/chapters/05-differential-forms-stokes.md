# 微分形式与斯托克斯定理

## 余切向量和外积

切空间的对偶空间 $T_p^*M$ 称为余切空间，其中的余切向量把切向量线性地映到实数。例如 $df_p(v)=v(f)$，坐标微分满足 $dx^i(\partial_j)=\delta^i_j$。

微分 $k$ 形式在每点给出随点光滑变化的交替 $k$ 重线性函数。两个一形式的外积为

$$
(\alpha\wedge\beta)(v,w)=\alpha(v)\beta(w)-\alpha(w)\beta(v).
$$

所以 $dx\wedge dy$ 在两个平面向量上的值就是它们张成的有向面积。若 $\alpha,\beta$ 的次数分别为 $k,\ell$，则 $\alpha\wedge\beta=(-1)^{k\ell}\beta\wedge\alpha$。同一个一形式与自身的外积为零。

## 外微分和拉回

记 $I=(i_1,\ldots,i_k)$ 为严格递增的指标组，$dx^I=dx^{i_1}\wedge\cdots\wedge dx^{i_k}$。局部写 $\omega=\sum_I a_I\,dx^I$，定义

$$
d\omega=\sum_{I,j}\partial_j a_I\,dx^j\wedge dx^I,\qquad
d(\alpha\wedge\beta)=d\alpha\wedge\beta+(-1)^k\alpha\wedge d\beta.
$$

再求一次外微分，混合偏导关于两个指标对称，外积反对称，各项相消，故 $d^2=0$。平面上 $d(P\,dx+Q\,dy)=(\partial_x Q-\partial_y P)\,dx\wedge dy$，第二项的负号来自交换微分的次序。

给定光滑映射 $F:M\to N$ 和 $N$ 上的 $k$ 形式 $\omega$，先把切向量推到目标空间，就能把形式拉回源空间。

$$
(F^*\omega)_p(v_1,\ldots,v_k)=\omega_{F(p)}(dF_pv_1,\ldots,dF_pv_k).
$$

拉回保持外积，且 $d(F^*\omega)=F^*(d\omega)$。例如 $F(r,\theta)=(r\cos\theta,r\sin\theta)$，代入 $d(r\cos\theta)\wedge d(r\sin\theta)$ 得 $F^*(dx\wedge dy)=r\,dr\wedge d\theta$。交换参数次序会改变符号。

## 定向、积分与边界

若能选取一组覆盖全流形的坐标图，使换坐标的雅可比行列式恒正，就能用这些图指定定向。在正向参数化 $\varphi:U\to M$ 中，若 $\varphi^*\eta=h\,du^1\wedge\cdots\wedge du^n$，则在该片上积分顶次形式 $\eta$ 就是计算 $\int_U h\,du^1\cdots du^n$。跨图时用单位分解把被积形式分开再求和。换元公式保证结果与分法无关。

设 $M$ 是定向的 $n$ 维光滑带边流形。边界采用外法向在前的约定，把指向外侧的横截向量放在边界正向基之前，所得的基在 $M$ 上应为正向。记 $\iota:\partial M\hookrightarrow M$ 为包含映射。对次数为 $n-1$ 且有紧支撑的光滑形式 $\omega$，广义斯托克斯定理给出

$$
\int_M d\omega=\int_{\partial M}\iota^*\omega.
$$

闭区间的右端取正、左端取负，就得到微积分基本定理。标准定向的单位圆盘 $D$ 的边界逆时针。取 $\omega=(x\,dy-y\,dx)/2$，则 $d\omega=dx\wedge dy$。沿 $\gamma(t)=(\cos t,\sin t)$ 拉回得 $dt/2$，边界积分为 $\pi$，与圆盘面积相同。

## 闭形式与德拉姆上同调

满足 $d\omega=0$ 的形式叫闭形式，可写成 $\omega=d\eta$ 的叫恰当形式。由 $d^2=0$ 知恰当必闭。记光滑 $k$ 形式空间为 $\Omega^k(M)$，德拉姆上同调刻画逆命题在整个流形上失效的程度。

$$
H^k_{\mathrm{dR}}(M)=
\frac{\ker(d:\Omega^k(M)\to\Omega^{k+1}(M))}
{\operatorname{im}(d:\Omega^{k-1}(M)\to\Omega^k(M))}.
$$

在去掉原点的平面上，$\eta=(-y\,dx+x\,dy)/(x^2+y^2)$ 满足 $d\eta=0$，在能连续选取辐角的小邻域内等于 $d\theta$。沿正向单位圆积分却得到 $2\pi$，而全局恰当的一形式沿任何闭曲线积分都为零。因此 $\eta$ 代表一个非零的一阶上同调类。此处不能直接对整个圆盘用斯托克斯定理，因为原点处没有定义 $\eta$。
