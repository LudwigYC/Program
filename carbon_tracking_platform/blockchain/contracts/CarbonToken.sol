// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title 碳代币合约
 */
contract CarbonToken {
    string public constant name = "Carbon Token";
    string public constant symbol = "CTK";
    uint8 public constant decimals = 18;
    uint256 public totalSupply;
    
    address public owner;
    address public carbonTradingContract;
    
    mapping(address => uint256) private balances;
    mapping(address => mapping(address => uint256)) private allowances;
    
    // 事件定义
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event TradingContractUpdated(address indexed oldContract, address indexed newContract);
    
    // 权限修饰符
    modifier onlyOwner() {
        require(msg.sender == owner, "CarbonToken: caller is not owner");
        _;
    }
    
    modifier onlyTradingContract() {
        require(msg.sender == carbonTradingContract, "CarbonToken: caller is not trading contract");
        _;
    }
    
    constructor(uint256 _initialSupply) {
        owner = msg.sender;
        totalSupply = _initialSupply * 10 ** uint256(decimals);
        balances[msg.sender] = totalSupply;
        emit Transfer(address(0), msg.sender, totalSupply);
    }
    
    /**
     * @dev 获取账户余额
     */
    function balanceOf(address account) public view returns (uint256) {
        return balances[account];
    }
    
    /**
     * @dev 代币转账
     */
    function transfer(address to, uint256 amount) public returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }
    
    /**
     * @dev 授权额度
     */
    function approve(address spender, uint256 amount) public returns (bool) {
        _approve(msg.sender, spender, amount);
        return true;
    }
    
    /**
     * @dev 查询授权额度
     */
    function allowance(address tokenOwner, address spender) public view returns (uint256) {
        return allowances[tokenOwner][spender];
    }
    
    /**
     * @dev 从授权账户转账
     */
    function transferFrom(address from, address to, uint256 amount) public returns (bool) {
        _spendAllowance(from, msg.sender, amount);
        _transfer(from, to, amount);
        return true;
    }
    
    /**
     * @dev 内部转账实现
     */
    function _transfer(address from, address to, uint256 amount) internal {
        require(from != address(0), "CarbonToken: transfer from zero address");
        require(to != address(0), "CarbonToken: transfer to zero address");
        require(amount > 0, "CarbonToken: transfer amount must be greater than zero");
        
        uint256 fromBalance = balances[from];
        require(fromBalance >= amount, "CarbonToken: insufficient balance");
        
        balances[from] = fromBalance - amount;
        balances[to] += amount;
        
        emit Transfer(from, to, amount);
    }
    
    /**
     * @dev 内部授权实现
     */
    function _approve(address tokenOwner, address spender, uint256 amount) internal {
        require(tokenOwner != address(0), "CarbonToken: approve from zero address");
        require(spender != address(0), "CarbonToken: approve to zero address");
        
        allowances[tokenOwner][spender] = amount;
        emit Approval(tokenOwner, spender, amount);
    }
    
    /**
     * @dev 内部消费授权额度
     */
    function _spendAllowance(address tokenOwner, address spender, uint256 amount) internal {
        uint256 currentAllowance = allowance(tokenOwner, spender);
        if (currentAllowance != type(uint256).max) {
            require(currentAllowance >= amount, "CarbonToken: insufficient allowance");
            _approve(tokenOwner, spender, currentAllowance - amount);
        }
    }
    
    /**
     * @dev 铸造新代币（仅交易合约可调用）
     */
    function mint(address to, uint256 amount) external onlyTradingContract {
        require(to != address(0), "CarbonToken: mint to zero address");
        
        totalSupply += amount;
        balances[to] += amount;
        
        emit Transfer(address(0), to, amount);
    }
    
    /**
     * @dev 销毁代币（仅交易合约可调用）
     */
    function burn(address from, uint256 amount) external onlyTradingContract {
        require(from != address(0), "CarbonToken: burn from zero address");
        
        uint256 accountBalance = balances[from];
        require(accountBalance >= amount, "CarbonToken: burn amount exceeds balance");
        
        balances[from] = accountBalance - amount;
        totalSupply -= amount;
        
        emit Transfer(from, address(0), amount);
    }
    
    /**
     * @dev 设置交易合约地址
     */
    function setTradingContract(address _tradingContract) external onlyOwner {
        require(_tradingContract != address(0), "CarbonToken: trading contract is zero address");
        
        emit TradingContractUpdated(carbonTradingContract, _tradingContract);
        carbonTradingContract = _tradingContract;
    }
    
    /**
     * @dev 转移合约所有权
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "CarbonToken: new owner is zero address");
        
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }
}