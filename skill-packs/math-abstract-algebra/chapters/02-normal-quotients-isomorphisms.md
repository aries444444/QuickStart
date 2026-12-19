# 正规子群、商群与同构定理

## 商群的乘法

$N\le G$ 正规是指对每个 $g\in G$ 都有 $gNg^{-1}=N$，等价于 $gN=Ng$。此时 $(aN)(bN)=abN$ 与代表元无关，因为
$$(an)(bm)=ab(b^{-1}nb)m\in abN\qquad(n,m\in N).$$
反过来，若乘法良定义，自然投影 $g\mapsto gN$ 是同态，核 $N$ 必正规。指数为 2 的子群左右陪集都只有自身与补集，故正规。在 $S_3$ 中，$H=\langle(12)\rangle$ 经 $(123)$ 共轭变为 $\langle(23)\rangle$，不能这样取商。

## 三个同构与子群对应

**第一同构定理** 同态 $f:G\to K$ 满足 $f(a)=f(b)\iff b^{-1}a\in\ker f$，故 $a\ker f\mapsto f(a)$ 给出 $G/\ker f\cong\operatorname{im}f$。例如行列式映射由对角阵取遍 $F^\times$，所以 $\mathrm{GL}_n(F)/\mathrm{SL}_n(F)\cong F^\times$，其中 $n\ge1$。

**第二同构定理** 若 $H\le G,N\trianglelefteq G$，则 $HN=NH$ 是子群。把自然投影限制到 $H$，像为 $HN/N$，核为 $H\cap N$，故 $H/(H\cap N)\cong HN/N$。例如 $4\mathbb Z/(12\mathbb Z)\cong2\mathbb Z/(6\mathbb Z)$，两边都是三阶群。

**第三同构定理** 若 $N\le M$ 且二者都在 $G$ 中正规，则 $gN\mapsto gM$ 是满同态，核为 $M/N$，故 $(G/N)/(M/N)\cong G/M$。仅知 $N\trianglelefteq M\trianglelefteq G$ 不够。$A_4$ 中三个双对换与单位元组成正规的克莱因四元群，其中任一二阶子群都被某个三循环移走。

对投影 $\pi:G\to G/N$，有 $\pi^{-1}\pi(H)=HN$。所以包含 $N$ 的子群与商群的全部子群由取像和取原像一一对应，保持包含、指数与正规性。遗漏 $N\le H$ 时，不同子群可能有相同的像。

## 交错群的单性

非平凡群若只有自身和平凡子群两个正规子群，就称为单群。设 $n\ge5$，取非平凡正规子群 $M\trianglelefteq A_n$ 及其中的非单位元 $\sigma$。若 $\sigma(a)=b$，取异于 $a,b$ 的 $c,d$ 并令 $\tau=(acd)$。共轭 $\sigma\tau\sigma^{-1}$ 的支集含 $b$，故 $\sigma\tau\sigma^{-1}\tau^{-1}\in M$ 非平凡，至多移动六个字母。

除三循环外，至多移动六点的非单位偶置换只有双对换、五循环、两个不交三循环及四循环乘对换。最后一种平方得双对换。对双对换 $(ab)(cd)$ 取 $\tau=(abe)$，其中 $e$ 是第五点，上述交换子为 $\tau^{-2}$。对五循环 $(abcde)$ 取 $\tau=(abc)$ 得 $(bcd)(acb)=(adb)$。对 $(abc)(def)$ 取 $\tau=(abd)$ 得 $(bce)(adb)$，是五循环。故 $M$ 总含三循环。

任意两个三循环在 $A_n$ 中共轭，若共轭置换为奇，可在源循环外交换两个字母调整符号。偶置换中的对换两两配对，共用一点时得到三循环，不交时用 $(ab)(cd)=(acb)(acd)$。于是三循环生成 $A_n$，故 $M=A_n$。
