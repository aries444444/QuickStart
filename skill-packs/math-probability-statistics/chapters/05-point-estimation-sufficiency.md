# 点估计、充分性与信息量

## 偏差、方差与相合性

用统计量 $T$ 估计 $g(\theta)$，偏差 $b_\theta=E_\theta T-g(\theta)$。平方误差中加减 $E_\theta T$，交叉项期望为零，故
$$E_\theta(T-g(\theta))^2=\operatorname{Var}_\theta T+b_\theta^2.$$
相合指对每个 $\theta$，$T_n$ 依概率趋于 $g(\theta)$。均方误差趋零由马尔可夫不等式推出相合。若样本独立同分布且方差有限非零，始终用第一项估计总体均值虽无偏却不相合。

矩估计把理论矩与样本矩相等后解参数，最大似然估计在参数空间内使联合密度或概率最大。例如独立样本来自 $(0,\theta)$ 上的均匀分布，取密度 $\theta^{-1}\mathbf1_{[0,\theta]}(x)$。由 $EX=\theta/2$ 得矩估计 $2\bar X$。记 $M=\max X_i$，似然在 $\theta\ge M$ 上为 $\theta^{-n}$，故最大似然估计为 $M$。由 $P(M\le x)=(x/\theta)^n$（$0\le x\le\theta$）得 $EM=n\theta/(n+1)$，且 $P(M\le\theta-\varepsilon)=(1-\varepsilon/\theta)^n\to0$（$0<\varepsilon<\theta$）。此估计有偏却相合。

## 因子分解与条件化

若给定 $T$ 后样本的条件分布可取为与 $\theta$ 无关的形式，则称 $T$ 充分。对欧氏样本空间上具有共同支配测度的离散或连续模型，费舍尔与奈曼因子分解定理给出等价条件
$$f_\theta(x)=g_\theta(T(x))h(x),$$
其中两因子非负，$h$ 与参数无关。离散时在同一取值的样本间求条件概率，公因子 $g_\theta$ 约去。反向把联合概率写成统计量的概率乘以条件概率即可。

独立伯努利样本的似然为 $p^S(1-p)^{n-S}$，故 $S=\sum X_i$ 充分。对任意平方可积估计量 $U$，拉奥与布莱克韦尔定理用 $E(U\mid S)$ 保持均值并减少或保持方差，减少量为 $E[\operatorname{Var}(U\mid S)]$。充分性保证条件期望可写成不含未知参数的统计量。取 $U=X_1$，由对称性 $E(X_1\mid S)=S/n$，方差从 $p(1-p)$ 降至 $p(1-p)/n$。

## 信息不等式

设标量参数为内点，支持集固定，密度在支持集内部为正且对参数可微，归一化积分和估计量期望均可在积分号下求导。记得分 $Z=\partial_\theta\log f_\theta(X)$，则 $E_\theta Z=0$，费舍尔信息 $I(\theta)=E_\theta Z^2$。若 $0<I(\theta)<\infty$，$T$ 平方可积且无偏估计 $g(\theta)$，则 $g'(\theta)=E_\theta(TZ)$。由协方差不等式得克拉美与拉奥下界
$$\operatorname{Var}_\theta T\ge\frac{g'(\theta)^2}{I(\theta)}.$$
独立样本得分相加，交叉项期望为零。伯努利样本在 $0<p<1$ 时总得分为 $(S-np)/[p(1-p)]$，信息为 $n/[p(1-p)]$，故 $S/n$ 达到下界。前述均匀模型的支持集随参数改变，忽略端点会错误地算出得分均值为 $-n/\theta$。
