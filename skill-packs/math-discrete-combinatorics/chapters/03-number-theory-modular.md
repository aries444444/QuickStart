# 整除、同余与剩余类

## 带余除法与素因子

对整数 $a$ 和正整数 $b$，取 $q=\lfloor a/b\rfloor$ 得唯一的 $a=bq+r,0\le r<b$。若有两种表示，余数差是 $b$ 的倍数且绝对值小于 $b$，只能为零。$\gcd(a,b)=\gcd(b,r)$，因为两对数的公因子相同。反复取余，非负余数严格下降，最后一个非零余数即最大公因数。

反向代入得贝祖等式 $ax+by=\gcd(a,b)$。例如 $35=2\times15+5$，故 $5=35-2\times15$。一般 $ax+by=c$ 有整数解当且仅当 $\gcd(a,b)\mid c$，必要性由整除，充分性把贝祖等式乘以 $c/\gcd(a,b)$。

素数 $p$ 若整除 $ab$ 而不整除 $a$，则 $\gcd(p,a)=1$，把 $px+ay=1$ 乘以 $b$ 得 $p\mid b$。算术基本定理说每个大于 1 的整数都可写成素数之积，且除次序外分解唯一。存在性用强归纳，唯一性从一边取出一个素因子，在另一边找到相同因子约去后归纳。

## 模运算与欧拉定理

$a\equiv b\pmod m$ 指 $m\mid a-b$，下设 $m>1$。同余可逐项相加、相乘。由贝祖等式，$a$ 有乘法逆元当且仅当 $\gcd(a,m)=1$。从 $ca\equiv cb\pmod m$ 只能直接推出 $a\equiv b\pmod{m/\gcd(c,m)}$。例如 $2\times1\equiv2\times4\pmod6$，但 $1\equiv4\pmod3$，$1\not\equiv4\pmod6$。

记 $\varphi(m)$ 为模 $m$ 的可逆剩余类数。若 $a$ 可逆，乘以 $a$ 将这些类置换。把乘积两边的可逆因子约去，得 $a^{\varphi(m)}\equiv1\pmod m$。取素数 $p$ 得费马小定理 $p\nmid a$ 时 $a^{p-1}\equiv1\pmod p$，从而对所有整数 $a$ 有 $a^p\equiv a\pmod p$。

## 中国剩余定理与 RSA

若 $m_i>1$ 两两互素，令 $M=\prod m_i,M_i=M/m_i$，取 $M_it_i\equiv1\pmod{m_i}$。则
$$x\equiv\sum_i a_iM_it_i\pmod M$$
同时满足 $x\equiv a_i\pmod{m_i}$，因每项只在相应模数下保留。两解之差被各模数整除，故被 $M$ 整除。例如模 3 余 2、模 5 余 3 得 $x\equiv2\times5\times2+3\times3\times2\equiv8\pmod{15}$。

RSA 的基本等式取不同素数 $p,q$，令 $n=pq,\varphi(n)=(p-1)(q-1)$。选与 $\varphi(n)$ 互素的正整数 $e$，取正整数 $d$ 满足 $ed\equiv1\pmod{\varphi(n)}$。对 $0\le m<n$，以公钥 $(n,e)$ 算 $c\equiv m^e\pmod n$，再算 $c^d\pmod n$。若 $p\mid m$，则 $m^{ed}\equiv m\equiv0\pmod p$，否则由费马小定理同样得 $m^{ed}\equiv m\pmod p$。模 $q$ 同理，由中国剩余定理恢复 $m$。直接对模 $n$ 用欧拉定理会漏掉与 $n$ 不互素的消息。
