package me.polonium.kasynobackend.games.plinko;

import me.polonium.kasynobackend.games.plinko.dto.PlinkoConfigResponse;
import me.polonium.kasynobackend.games.plinko.dto.PlinkoDropRequest;
import me.polonium.kasynobackend.games.plinko.dto.PlinkoDropResponse;
import me.polonium.kasynobackend.games.plinko.dto.PlinkoHistoryItemResponse;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/games/plinko")
public class PlinkoController {

    private final PlinkoService plinkoService;

    public PlinkoController(PlinkoService plinkoService) {
        this.plinkoService = plinkoService;
    }

    @GetMapping("/config")
    public PlinkoConfigResponse getConfig() {
        return plinkoService.getConfig();
    }

    @GetMapping("/history")
    public List<PlinkoHistoryItemResponse> getHistory(
            Authentication authentication,
            @RequestParam(defaultValue = "20") int limit
    ) {
        Long userId = (Long) authentication.getPrincipal();
        return plinkoService.getRecentDrops(userId, limit);
    }

    @PostMapping("/drop")
    public PlinkoDropResponse drop(
            @RequestBody PlinkoDropRequest request,
            Authentication authentication
    ) {
        Long userId = (Long) authentication.getPrincipal();
        return plinkoService.drop(
                userId,
                request == null ? null : request.bet(),
                request == null ? null : request.risk(),
                request == null ? null : request.rows()
        );
    }
}
