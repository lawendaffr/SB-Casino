package me.polonium.kasynobackend.games.plinko;

import me.polonium.kasynobackend.balance.BalanceService;
import me.polonium.kasynobackend.entity.GameDefinition;
import me.polonium.kasynobackend.entity.GameRecord;
import me.polonium.kasynobackend.entity.PlinkoGame;
import me.polonium.kasynobackend.entity.PlinkoRisk;
import me.polonium.kasynobackend.games.GameOperations;
import me.polonium.kasynobackend.games.plinko.dto.PlinkoConfigResponse;
import me.polonium.kasynobackend.games.plinko.dto.PlinkoDropResponse;
import me.polonium.kasynobackend.games.plinko.dto.PlinkoHistoryItemResponse;
import me.polonium.kasynobackend.repository.GameDefinitionRepository;
import me.polonium.kasynobackend.repository.PlinkoGameRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;

@Service
public class PlinkoService {

    public static final String GAME_TYPE = "PLINKO";
    private static final long MAX_BET = 1_000_000L;

    private final PlinkoGameRepository plinkoGameRepository;
    private final GameDefinitionRepository gameDefinitionRepository;
    private final GameOperations gameOperations;
    private final BalanceService balanceService;
    private final SecureRandom random = new SecureRandom();

    public PlinkoService(
            PlinkoGameRepository plinkoGameRepository,
            GameDefinitionRepository gameDefinitionRepository,
            GameOperations gameOperations,
            BalanceService balanceService
    ) {
        this.plinkoGameRepository = plinkoGameRepository;
        this.gameDefinitionRepository = gameDefinitionRepository;
        this.gameOperations = gameOperations;
        this.balanceService = balanceService;
    }

    @Transactional(readOnly = true)
    public PlinkoConfigResponse getConfig() {
        GameDefinition definition = gameDefinitionRepository.findById(GAME_TYPE)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Plinko is not configured"));
        return new PlinkoConfigResponse(
                definition.isEnabled(),
                Math.min(MAX_BET, definition.getMaxBet()),
                PlinkoPaytable.SUPPORTED_ROWS,
                PlinkoPaytable.asDecimalTable()
        );
    }

    @Transactional(readOnly = true)
    public List<PlinkoHistoryItemResponse> getRecentDrops(Long userId, int limit) {
        int safeLimit = Math.min(50, Math.max(1, limit));
        return plinkoGameRepository
                .findByUserIdOrderByCreatedAtDescIdDesc(userId, PageRequest.of(0, safeLimit))
                .stream()
                .map(game -> new PlinkoHistoryItemResponse(
                        game.getId(),
                        game.getBet(),
                        game.getRiskLevel().name(),
                        game.getRowsCount(),
                        game.getSlotIndex(),
                        game.getMultiplierBps() / 100.0,
                        game.getPayout(),
                        game.getPayout() - game.getBet(),
                        game.getResult(),
                        game.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    public PlinkoDropResponse drop(Long userId, Long betInput, PlinkoRisk risk, Integer rowsInput) {
        if (betInput == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Bet is required");
        }
        if (rowsInput == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rows must be 8, 12, or 16");
        }

        long bet = betInput;
        int rows = rowsInput;
        List<Integer> table = PlinkoPaytable.getMultipliersBps(risk, rows);

        GameRecord record = gameOperations.start(userId, GAME_TYPE, bet, MAX_BET);

        List<String> path = new ArrayList<>(rows);
        StringBuilder encodedPath = new StringBuilder(rows);
        int slotIndex = 0;
        for (int i = 0; i < rows; i++) {
            boolean goRight = random.nextBoolean();
            if (goRight) {
                slotIndex++;
                path.add("R");
                encodedPath.append('R');
            } else {
                path.add("L");
                encodedPath.append('L');
            }
        }

        int multiplierBps = table.get(slotIndex);
        long payout = Math.multiplyExact(bet, (long) multiplierBps) / 100L;
        String result = determineResult(bet, payout);

        gameOperations.settle(record, result, payout);

        PlinkoGame game = new PlinkoGame();
        game.setUser(record.getUser());
        game.setGameRecord(record);
        game.setBet(bet);
        game.setRiskLevel(risk);
        game.setRowsCount(rows);
        game.setSlotIndex(slotIndex);
        game.setMultiplierBps(multiplierBps);
        game.setPayout(payout);
        game.setPath(encodedPath.toString());
        game.setResult(result);

        PlinkoGame saved = plinkoGameRepository.saveAndFlush(game);

        return new PlinkoDropResponse(
                saved.getId(),
                bet,
                risk.name(),
                rows,
                path,
                slotIndex,
                multiplierBps / 100.0,
                payout,
                payout - bet,
                result,
                balanceService.getBalance(userId),
                saved.getCreatedAt()
        );
    }

    private String determineResult(long bet, long payout) {
        if (payout > bet) {
            return "PLINKO_WIN";
        }
        if (payout == bet) {
            return "PUSH";
        }
        return "PLINKO_LOSS";
    }
}
