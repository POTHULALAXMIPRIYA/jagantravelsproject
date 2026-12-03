package com.jagan.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "pricing_rule_config")
public class PricingRuleConfig {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "rule_name", unique = true, nullable = false)
    private String ruleName;

    @Column(name = "active", nullable = false)
    private Boolean active = true;

    @Column(name = "percentage", nullable = false)
    private Double percentage = 0.0;

    public PricingRuleConfig() {}

    public PricingRuleConfig(String ruleName, Boolean active, Double percentage) {
        this.ruleName = ruleName;
        this.active = active;
        this.percentage = percentage;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getRuleName() {
        return ruleName;
    }

    public void setRuleName(String ruleName) {
        this.ruleName = ruleName;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }

    public Double getPercentage() {
        return percentage;
    }

    public void setPercentage(Double percentage) {
        this.percentage = percentage;
    }
}
