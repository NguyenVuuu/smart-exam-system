FROM mrkushalsm/judge0:cgv2
USER root
RUN sed -i 's@sudo tee /api/environment@sudo tee /api/environment > /dev/null@' \
    /api/scripts/server /api/scripts/workers
USER judge0
