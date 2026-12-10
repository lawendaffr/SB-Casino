package me.polonium.kasynobackend.games.plinko.dto;

import java.time.LocalDateTime;

public record PlinkoHistoryItemResponse(
        Long gameId,
        long bet,
        String risk,
        int rows,
        int slotIndex,
        double multiplier,
        long payout,
        long netResult,
        String result,
        LocalDateTime createdAt
) {
}
