package me.polonium.kasynobackend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "plinko_games")
public class PlinkoGame {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "game_record_id", unique = true)
    private GameRecord gameRecord;

    @Column(nullable = false)
    private long bet;

    @Enumerated(EnumType.STRING)
    @Column(name = "risk_level", nullable = false, length = 16)
    private PlinkoRisk riskLevel;

    @Column(name = "rows_count", nullable = false)
    private int rowsCount;

    @Column(name = "slot_index", nullable = false)
    private int slotIndex;

    @Column(name = "multiplier_bps", nullable = false)
    private int multiplierBps;

    @Column(nullable = false)
    private long payout;

    @Column(nullable = false, length = 32)
    private String path;

    @Column(nullable = false, length = 30)
    private String result;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public GameRecord getGameRecord() {
        return gameRecord;
    }

    public void setGameRecord(GameRecord gameRecord) {
        this.gameRecord = gameRecord;
    }

    public long getBet() {
        return bet;
    }

    public void setBet(long bet) {
        this.bet = bet;
    }

    public PlinkoRisk getRiskLevel() {
        return riskLevel;
    }

    public void setRiskLevel(PlinkoRisk riskLevel) {
        this.riskLevel = riskLevel;
    }

    public int getRowsCount() {
        return rowsCount;
    }

    public void setRowsCount(int rowsCount) {
        this.rowsCount = rowsCount;
    }

    public int getSlotIndex() {
        return slotIndex;
    }

    public void setSlotIndex(int slotIndex) {
        this.slotIndex = slotIndex;
    }

    public int getMultiplierBps() {
        return multiplierBps;
    }

    public void setMultiplierBps(int multiplierBps) {
        this.multiplierBps = multiplierBps;
    }

    public long getPayout() {
        return payout;
    }

    public void setPayout(long payout) {
        this.payout = payout;
    }

    public String getPath() {
        return path;
    }

    public void setPath(String path) {
        this.path = path;
    }

    public String getResult() {
        return result;
    }

    public void setResult(String result) {
        this.result = result;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
