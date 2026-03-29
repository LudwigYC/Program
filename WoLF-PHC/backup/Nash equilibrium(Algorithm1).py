def algorithm1_miner_nash_equilibrium(lambda_list, R, N=1):
    """
    计算矿工的纳什均衡策略（基于论文Algorithm 1）
    输入：
        lambda_list: 矿工的边际成本列表（未排序）
        R: 平台设置的区块奖励
        N: 每日生成的区块数（默认值1）
    输出：
        mu_star: 排序后矿工的最优算力策略（按lambda升序排列）
        S_prime: 活跃矿工集合（排序后的索引）
        q: 活跃矿工数量
        total_mu: 总算力
    """
    sorted_lambdas = sorted(lambda_list)  # 排序后的边际成本
    n = len(sorted_lambdas)               # 矿工总数
    
    S_prime = set(range(2))  # 初始活跃矿工集合
    q = 2
    
    while q < n:
        sum_lambda_S_prime = sum(sorted_lambdas[i] for i in S_prime)  # 当前S'中lambda总和
        if sorted_lambdas[q] < sum_lambda_S_prime / (q - 1):  # 扩展活跃矿工条件
            S_prime.add(q)
            q += 1
        else:
            break
    
    mu_star = [0.0] * n  # 排序后矿工的最优算力
    sum_lambda_S_prime = sum(sorted_lambdas[i] for i in S_prime)  # sum(λ_j ∈ S')
    
    for i in range(n):
        if i in S_prime:
            # 活跃矿工的最优算力（论文公式15）
            mu_star[i] = (R * N * (q - 1) / sum_lambda_S_prime) * \
                       (1 - ((q - 1) * sorted_lambdas[i] / sum_lambda_S_prime))
        else:
            mu_star[i] = 0.0  # 非活跃矿工算力为0
    
    total_mu = sum(mu_star)  # 计算总算力
    return mu_star, S_prime, q, total_mu


def compute_platform_metrics(lambda_list, R, alpha=10.0, beta=1.0, N=144):
    """
    计算平台的效用和导数（用于优化R）
    输入：
        lambda_list: 矿工边际成本列表
        R: 区块奖励
        alpha: 平台对算力的敏感系数
        beta: Sigmoid函数缩放参数
        N: 每日区块数
    输出：
        utility: 平台效用值
        dU_dR: 平台效用对R的导数
        total_mu: 矿工总算力
    """
    # 获取矿工的纳什均衡算力
    mu_star, S_prime, q, total_mu = algorithm1_miner_nash_equilibrium(lambda_list, R, N)
    
    # 计算Sigmoid项
    sigmoid_arg = beta * total_mu
    sigmoid_term = 1 / (1 + np.exp(-sigmoid_arg))
    sigmoid_deriv = sigmoid_term * (1 - sigmoid_term)  # Sigmoid导数
    
    # 计算平台效用
    utility = alpha * (sigmoid_term - 0.5) - R
    
    # 计算效用对R的导数（使用链式法则）
    # dU/dR = alpha * beta * sigmoid_deriv * d(total_mu)/dR - 1
    
    # 计算d(total_mu)/dR（考虑活跃矿工数量q变化的情况）
    sorted_lambdas = sorted(lambda_list)
    
    if q == 0:
        dtotal_mu_dR = 0
    else:
        sum_lambda_S_prime = sum(sorted_lambdas[i] for i in S_prime)
        
        # 基本导数项（活跃矿工数量q固定时）
        dtotal_mu_dR_base = N * (q - 1)**2 / sum_lambda_S_prime
        
        # 检查是否处于q变化的边界情况
        if q < len(sorted_lambdas):
            # 计算q+1时的阈值
            next_lambda = sorted_lambdas[q]
            current_threshold = sum_lambda_S_prime / (q - 1)
            
            # 如果接近q变化的边界，需要调整导数计算
            if abs(next_lambda - current_threshold) < 1e-8:
                # 边界情况：使用左右导数的平均值
                # 左侧导数（q固定）
                left_deriv = dtotal_mu_dR_base
                
                # 右侧导数（q+1）
                sum_lambda_new = sum_lambda_S_prime + next_lambda
                right_deriv = N * q**2 / sum_lambda_new
                
                dtotal_mu_dR = (left_deriv + right_deriv) / 2
            else:
                dtotal_mu_dR = dtotal_mu_dR_base
        else:
            # 已达到最大活跃矿工数量，q无法再增加
            dtotal_mu_dR = dtotal_mu_dR_base
    
    # 添加理论验证
    if q >= 2:
        # 验证导数符号是否符合预期
        assert dtotal_mu_dR > 0, f"导数应为正，但得到{dtotal_mu_dR}"  # 增加R应该会增加总算力
    
    dU_dR = alpha * beta * sigmoid_deriv * dtotal_mu_dR - 1
    
    return utility, dU_dR, total_mu


def calculate_platform_optimal_R(lambda_list, alpha=10.0, beta=1.0, N=144, 
                                R_low=0.0, R_high=20.0, epsilon=1e-6, max_iter=100):
    """
    计算平台的最优区块奖励R*（牛顿法结合黄金分割搜索）
    输入：
        lambda_list: 矿工边际成本列表
        alpha, beta: 平台效用函数参数
        N: 每日区块数
        R_low, R_high: 搜索区间
        epsilon: 收敛精度
        max_iter: 最大迭代次数
    输出：
        R_opt: 最优区块奖励
        U_opt: 最优效用值
        total_mu_opt: 最优总算力
        convergence: 收敛状态
    """
    # 理论验证：检查是否满足非零最优解条件
    sorted_lambdas = sorted(lambda_list)
    n = len(sorted_lambdas)
    if n >= 2:
        S_prime = set(range(2))
        sum_lambda_S_prime = sum(sorted_lambdas[i] for i in S_prime)
        theoretical_max_total_mu = N * R_high * (2 - 1)**2 / sum_lambda_S_prime
        if alpha * beta * theoretical_max_total_mu < 1:
            return 0.0, -0.5*alpha, 0.0, "theoretical_zero"
    
    # 牛顿法优化
    R_current = (R_low + R_high) / 2
    
    for iter_count in range(max_iter):
        U, dU_dR, total_mu = compute_platform_metrics(lambda_list, R_current, alpha, beta, N)
        
        if abs(dU_dR) < epsilon:
            return R_current, U, total_mu, "converged"
        
        # 计算二阶导数（近似）
        h = 1e-4
        R_plus = max(R_low, min(R_high, R_current + h))
        R_minus = max(R_low, min(R_high, R_current - h))
        _, dU_dR_plus, _ = compute_platform_metrics(lambda_list, R_plus, alpha, beta, N)
        _, dU_dR_minus, _ = compute_platform_metrics(lambda_list, R_minus, alpha, beta, N)
        d2U_dR2 = (dU_dR_plus - dU_dR_minus) / (2 * h)
        
        # 确保二阶导数不为零
        if abs(d2U_dR2) < 1e-8:
            d2U_dR2 = 1e-8 if d2U_dR2 >= 0 else -1e-8
        
        # 牛顿法更新
        R_next = R_current - dU_dR / d2U_dR2
        
        # 确保在搜索区间内
        R_next = max(R_low, min(R_high, R_next))
        
        # 检查收敛
        if abs(R_next - R_current) < epsilon:
            return R_next, compute_platform_metrics(lambda_list, R_next, alpha, beta, N)[0], \
                   compute_platform_metrics(lambda_list, R_next, alpha, beta, N)[2], "converged"
        
        R_current = R_next
    
    # 如果牛顿法不收敛，使用黄金分割搜索作为备选
    phi = (1 + np.sqrt(5)) / 2  # 黄金比例
    
    for iter_count in range(max_iter):
        R1 = R_high - (R_high - R_low) / phi
        R2 = R_low + (R_high - R_low) / phi
        
        U1, _, _ = compute_platform_metrics(lambda_list, R1, alpha, beta, N)
        U2, _, _ = compute_platform_metrics(lambda_list, R2, alpha, beta, N)
        
        if U1 >= U2:
            R_high = R2
        else:
            R_low = R1
        
        if (R_high - R_low) < epsilon:
            R_opt = (R_low + R_high) / 2
            U_opt, _, total_mu_opt = compute_platform_metrics(lambda_list, R_opt, alpha, beta, N)
            return R_opt, U_opt, total_mu_opt, "golden_section"
    
    # 最终结果
    R_opt = (R_low + R_high) / 2
    U_opt, _, total_mu_opt = compute_platform_metrics(lambda_list, R_opt, alpha, beta, N)
    return R_opt, U_opt, total_mu_opt, "max_iter_reached"


def solve_stackelberg_equilibrium(lambda_list, alpha=10.0, beta=1.0, N=144):
    """
    求解完整的斯塔克伯格均衡（矿工和平台的最优策略）
    输入：
        lambda_list: 矿工边际成本列表
        alpha, beta: 平台效用函数参数
        N: 每日区块数
    输出：
        R_opt: 平台最优区块奖励
        mu_star: 矿工最优算力分配
        S_prime: 活跃矿工集合
        q: 活跃矿工数量
        platform_utility: 平台最优效用
        total_mu: 矿工总算力
    """
    # 求解平台最优R*
    R_opt, platform_utility, total_mu_opt, convergence = calculate_platform_optimal_R(lambda_list, alpha, beta, N)
    
    # 使用最优R*求解矿工的纳什均衡
    mu_star, S_prime, q, total_mu = algorithm1_miner_nash_equilibrium(lambda_list, R_opt, N)
    
    return R_opt, mu_star, S_prime, q, platform_utility, total_mu


# 论文示例验证
if __name__ == "__main__":
    import numpy as np
    
    # 示例1：3个矿工，边际成本按任意顺序输入
    lambda_list = [3.0, 1.0, 2.0]  # 原始输入（未排序）
    R = 10.0                       # 区块奖励
    N = 144                        # 每日区块数
    
    print("=== 论文Algorithm 1 输出结果 ===")
    print(f"输入：边际成本列表（未排序）={lambda_list}, R={R}, N={N}")
    
    # 调用算法1
    mu_star, S_prime, q, total_mu = algorithm1_miner_nash_equilibrium(lambda_list, R, N)
    
    # 输出结果
    print(f"\n1. 排序后边际成本：{sorted(lambda_list)}")
    print(f"2. 活跃矿工集合S'（排序后索引）：{S_prime}")
    print(f"3. 活跃矿工数量q：{q}")
    print(f"4. 排序后矿工最优算力μ*：{[round(x, 6) for x in mu_star]}")
    print(f"5. 矿工总算力：{round(total_mu, 6)}")
    
    # 验证核心约束（论文推论1）
    print(f"\n=== 论文推论1验证（λ_i ≤ λ_j → μ_i* ≥ μ_j*）===")
    sorted_lambda = sorted(lambda_list)
    for i in range(q):
        for j in range(i+1, q):
            assert sorted_lambda[i] <= sorted_lambda[j], f"λ_{i+1}={sorted_lambda[i]} > λ_{j+1}={sorted_lambda[j]}"
            assert mu_star[i] >= mu_star[j], f"μ_{i+1}*={mu_star[i]} < μ_{j+1}*={mu_star[j]}，违反推论1"
    print("推论1验证通过：边际成本越低，最优算力越高")
    
    # 示例2：多矿工场景（5个矿工）
    print(f"\n=== 多矿工场景测试 ===")
    lambda_list_2 = [0.8, 1.2, 0.9, 1.5, 1.1]
    mu_star_2, S_prime_2, q_2, total_mu_2 = algorithm1_miner_nash_equilibrium(lambda_list_2, R=8.0, N=144)
    print(f"排序后边际成本：{sorted(lambda_list_2)}")
    print(f"活跃矿工数量q：{q_2}")
    print(f"排序后矿工最优算力μ*：{[round(x, 6) for x in mu_star_2]}")
    print(f"矿工总算力：{round(total_mu_2, 6)}")
    
    # 示例3：平台最优策略求解（调整参数）
    print(f"\n=== 平台子博弈最优策略求解 ===")
    lambda_list_3 = [3.0, 1.0, 2.0]
    alpha = 100.0   # 增加平台对算力的敏感度
    beta = 0.01     # 降低sigmoid函数的缩放，避免过早饱和
    
    R_opt, mu_star_opt, S_prime_opt, q_opt, platform_utility, total_mu_opt = \
        solve_stackelberg_equilibrium(lambda_list_3, alpha, beta, N=144)
    
    print(f"\n平台参数：α={alpha}, β={beta}")
    print(f"平台最优区块奖励 R* = {round(R_opt, 6)}")
    print(f"平台最优效用 U* = {round(platform_utility, 6)}")
    print(f"活跃矿工数量 q = {q_opt}")
    print(f"活跃矿工集合 S' = {S_prime_opt}")
    print(f"矿工最优算力分配 μ* = {[round(x, 6) for x in mu_star_opt]}")
    print(f"矿工总算力 Σμ_i = {round(total_mu_opt, 6)}")
    
    # 验证一阶条件
    print(f"\n=== 一阶条件验证 ===")
    U, dU_dR, _ = compute_platform_metrics(lambda_list_3, R_opt, alpha, beta, N=144)
    print(f"平台效用对R的导数 dU/dR = {round(dU_dR, 6)}")
    if abs(dU_dR) < 1e-5:
        print("一阶条件满足：dU/dR ≈ 0")
    else:
        print("一阶条件不满足，结果可能是局部最优或边界解")
    
    # 示例4：不同参数组合测试
    print(f"\n=== 不同参数组合策略对比 ===")
    
    # 参数组合1：高敏感度，低缩放
    print("\n参数组合1：α=100.0, β=0.005")
    R_opt1, mu_star_opt1, S_prime_opt1, q_opt1, platform_utility1, total_mu_opt1 = \
        solve_stackelberg_equilibrium(lambda_list_3, 100.0, 0.005, N=144)
    print(f"  R* = {round(R_opt1, 4)}, U* = {round(platform_utility1, 4)}, Σμ_i = {round(total_mu_opt1, 2)}")
    
    # 参数组合2：中等敏感度，中等缩放
    print("\n参数组合2：α=50.0, β=0.01")
    R_opt2, mu_star_opt2, S_prime_opt2, q_opt2, platform_utility2, total_mu_opt2 = \
        solve_stackelberg_equilibrium(lambda_list_3, 50.0, 0.01, N=144)
    print(f"  R* = {round(R_opt2, 4)}, U* = {round(platform_utility2, 4)}, Σμ_i = {round(total_mu_opt2, 2)}")
    
    # 参数组合3：低敏感度，高缩放
    print("\n参数组合3：α=10.0, β=0.1")
    R_opt3, mu_star_opt3, S_prime_opt3, q_opt3, platform_utility3, total_mu_opt3 = \
        solve_stackelberg_equilibrium(lambda_list_3, 10.0, 0.1, N=144)
    print(f"  R* = {round(R_opt3, 4)}, U* = {round(platform_utility3, 4)}, Σμ_i = {round(total_mu_opt3, 2)}")
    
    # 示例5：完整的斯塔克伯格均衡总结
    print(f"\n=== 完整斯塔克伯格均衡总结 ===")
    print(f"\n矿工子博弈（固定R=10）:")
    print(f"  活跃矿工数量：{q}")
    print(f"  算力分配：{[round(x, 2) for x in mu_star]}")
    print(f"  总算力：{round(total_mu, 2)}")
    
    print(f"\n平台子博弈（最优R*={round(R_opt, 4)}）:")
    print(f"  平台效用：{round(platform_utility, 4)}")
    print(f"  活跃矿工数量：{q_opt}")
    print(f"  算力分配：{[round(x, 2) for x in mu_star_opt]}")
    print(f"  总算力：{round(total_mu_opt, 2)}")
    
    print(f"\n结论：")
    print(f"  1. 平台通过设置最优奖励R*={round(R_opt, 4)}，最大化自身效用")
    print(f"  2. 矿工根据R*调整算力，形成纳什均衡")
    print(f"  3. 总算力从固定R时的{round(total_mu, 2)}变化到最优R*时的{round(total_mu_opt, 2)}")