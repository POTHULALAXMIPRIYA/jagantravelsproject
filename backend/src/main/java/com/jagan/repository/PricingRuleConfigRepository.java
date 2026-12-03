package com.jagan.repository;

import com.jagan.entity.PricingRuleConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface PricingRuleConfigRepository extends JpaRepository<PricingRuleConfig, Long> {
    Optional<PricingRuleConfig> findByRuleName(String ruleName);
}
